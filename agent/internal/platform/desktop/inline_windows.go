//go:build windows

package desktop

// Inline shortcuts run on a dedicated low-level hook thread. The callback only
// recognizes a bounded ;alias and queues work; SQLite, UIA and SendInput run
// elsewhere. No arbitrary keystrokes or clip text are logged.

import (
	"errors"
	"path/filepath"
	"runtime"
	"strings"
	"sync/atomic"
	"syscall"
	"time"
	"unicode/utf16"
	"unsafe"
)

const (
	whKeyboardLL      = 13
	whMouseLL         = 14
	wmKeyDown         = 0x0100
	wmKeyUp           = 0x0101
	wmSysKeyDown      = 0x0104
	wmSysKeyUp        = 0x0105
	inlineLButtonDown = 0x0201
	inlineRButtonDown = 0x0204
	inlineMButtonDown = 0x0207
	vkBack            = 0x08
	vkTab             = 0x09
	vkReturn          = 0x0D
	vkSpace           = 0x20
	keyEventUp        = 0x0002
	keyEventUnicode   = 0x0004
	llInjected        = 0x10
)

var (
	inlineCurrent              atomic.Pointer[inlineHook]
	inlineCallback             = syscall.NewCallback(inlineKeyboardProc)
	inlineMouseCallback        = syscall.NewCallback(inlineMouseProc)
	setWindowsHookEx           = user32.NewProc("SetWindowsHookExW")
	unhookWindowsHookEx        = user32.NewProc("UnhookWindowsHookEx")
	callNextHookEx             = user32.NewProc("CallNextHookEx")
	getKeyboardState           = user32.NewProc("GetKeyboardState")
	getAsyncKeyStateInline     = user32.NewProc("GetAsyncKeyState")
	toUnicodeEx                = user32.NewProc("ToUnicodeEx")
	getKeyboardLayout          = user32.NewProc("GetKeyboardLayout")
	getForegroundWindowInline  = user32.NewProc("GetForegroundWindow")
	getGUIThreadInfo           = user32.NewProc("GetGUIThreadInfo")
	getClassNameW              = user32.NewProc("GetClassNameW")
	openInputDesktop           = user32.NewProc("OpenInputDesktop")
	closeDesktop               = user32.NewProc("CloseDesktop")
	getUserObjectInformationW  = user32.NewProc("GetUserObjectInformationW")
	openProcess                = kernel32.NewProc("OpenProcess")
	closeHandleInline          = kernel32.NewProc("CloseHandle")
	queryFullProcessImageNameW = kernel32.NewProc("QueryFullProcessImageNameW")
	coInitializeEx             = syscall.NewLazyDLL("ole32.dll").NewProc("CoInitializeEx")
	coUninitialize             = syscall.NewLazyDLL("ole32.dll").NewProc("CoUninitialize")
	inlineCoCreateInstance     = syscall.NewLazyDLL("ole32.dll").NewProc("CoCreateInstance")
	inlineSysStringLen         = syscall.NewLazyDLL("oleaut32.dll").NewProc("SysStringLen")
	inlineSysFreeString        = syscall.NewLazyDLL("oleaut32.dll").NewProc("SysFreeString")
)

type lowLevelKey struct {
	VK, Scan, Flags, Time uint32
	Extra                 uintptr
}
type guiThreadInfo struct {
	Size, Flags                                        uint32
	Active, Focus, Capture, MenuOwner, MoveSize, Caret uintptr
	CaretRect                                          rect
}
type inlineCandidate struct {
	alias      string
	window     uintptr
	focus      uintptr
	generation uint64
}
type inlineHook struct {
	thread     atomic.Uint32
	hook       atomic.Uintptr
	mouseHook  atomic.Uintptr
	generation atomic.Uint64
	excluded   atomic.Value // map[string]bool
	lookup     func(string) (InlineClip, bool, error)
	restore    func(string) error
	queue      chan inlineCandidate
	done       chan struct{}
	disabled   atomic.Bool
	status     atomic.Value // InlineStatus; reason codes only, never typed text
	attempts   atomic.Uint64
	expanded   atomic.Uint64
	matcher    inlineMatcher    // hook thread only
	window     uintptr          // hook thread only
	pending    *inlineCandidate // hook thread only; waits for the delimiter key to reach the app
}

func (h *Host) SetInlineLookup(lookup func(string) (InlineClip, bool, error)) {
	h.mu.Lock()
	h.inlineLookup = lookup
	h.mu.Unlock()
}

func (h *Host) SetInlineImageRestore(restore func(string) error) {
	h.mu.Lock()
	h.inlineImageRestore = restore
	h.mu.Unlock()
}

func (h *Host) SetInlinePauseHandler(pause func()) {
	h.mu.Lock()
	h.onInlinePause = pause
	h.mu.Unlock()
}

func (h *Host) SetInlineOptions(enabled bool, exclusions string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	if !enabled {
		if h.inline != nil {
			h.inline.close()
			h.inline = nil
		}
		return nil
	}
	if h.inline == nil {
		if h.inlineLookup == nil {
			return errors.New("inline clip lookup unavailable")
		}
		hook, err := newInlineHook(h.inlineLookup, h.inlineImageRestore)
		if err != nil {
			return err
		}
		h.inline = hook
	}
	h.inline.setExcluded(exclusions)
	return nil
}

func (h *Host) InlineStatus() InlineStatus {
	h.mu.Lock()
	hook := h.inline
	h.mu.Unlock()
	if hook == nil {
		return InlineStatus{State: "off"}
	}
	reason, _ := hook.status.Load().(string)
	return InlineStatus{State: "on", Reason: reason, Attempts: hook.attempts.Load(), Expanded: hook.expanded.Load()}
}

func (h *inlineHook) setExcluded(value string) {
	items := map[string]bool{}
	for _, name := range strings.Split(value, ",") {
		name = strings.ToLower(strings.TrimSpace(name))
		if name != "" {
			items[name] = true
		}
	}
	h.excluded.Store(items)
}

func newInlineHook(lookup func(string) (InlineClip, bool, error), restore func(string) error) (*inlineHook, error) {
	h := &inlineHook{lookup: lookup, restore: restore, queue: make(chan inlineCandidate, 8), done: make(chan struct{})}
	h.status.Store("waiting")
	h.setExcluded("")
	ready := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		id, _, _ := getCurrentThreadID.Call()
		h.thread.Store(uint32(id))
		inlineCurrent.Store(h)
		hook, _, err := setWindowsHookEx.Call(whKeyboardLL, inlineCallback, 0, 0)
		if hook == 0 {
			inlineCurrent.CompareAndSwap(h, nil)
			ready <- errors.New("Windows keyboard hook unavailable: " + err.Error())
			close(h.done)
			return
		}
		h.hook.Store(hook)
		mouse, _, mouseErr := setWindowsHookEx.Call(whMouseLL, inlineMouseCallback, 0, 0)
		if mouse == 0 {
			unhookWindowsHookEx.Call(hook)
			inlineCurrent.CompareAndSwap(h, nil)
			ready <- errors.New("Windows mouse focus hook unavailable: " + mouseErr.Error())
			close(h.done)
			return
		}
		h.mouseHook.Store(mouse)
		ready <- nil
		var msg message
		for {
			result, _, _ := getMessage.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if result == 0 || result == ^uintptr(0) {
				break
			}
		}
		unhookWindowsHookEx.Call(hook)
		unhookWindowsHookEx.Call(mouse)
		inlineCurrent.CompareAndSwap(h, nil)
		close(h.done)
	}()
	if err := <-ready; err != nil {
		return nil, err
	}
	workerReady := make(chan error, 1)
	go h.worker(workerReady)
	if err := <-workerReady; err != nil {
		h.close()
		return nil, err
	}
	return h, nil
}

func inlineMouseProc(code, wparam, lparam uintptr) uintptr {
	if h := inlineCurrent.Load(); h != nil && int32(code) >= 0 && (wparam == inlineLButtonDown || wparam == inlineRButtonDown || wparam == inlineMButtonDown) {
		h.matcher.reset()
		h.pending = nil
	}
	result, _, _ := callNextHookEx.Call(0, code, wparam, lparam)
	return result
}

func (h *inlineHook) close() {
	h.disabled.Store(true)
	if thread := h.thread.Load(); thread != 0 {
		postThreadMessage.Call(uintptr(thread), wmQuit, 0, 0)
	}
	<-h.done
	close(h.queue)
	// An unresponsive UIA provider must not delay the kill switch. The worker
	// checks disabled before any injection after its current call returns.
}

func inlineKeyboardProc(code, wparam, lparam uintptr) uintptr {
	pass := func() uintptr { result, _, _ := callNextHookEx.Call(0, code, wparam, lparam); return result }
	h := inlineCurrent.Load()
	if h == nil || int32(code) < 0 {
		return pass()
	}
	key := (*lowLevelKey)(unsafe.Pointer(lparam))
	if key.Flags&llInjected != 0 {
		return pass()
	}
	if wparam == wmKeyUp || wparam == wmSysKeyUp {
		if key.VK == vkSpace && h.pending != nil {
			candidate := *h.pending
			h.pending = nil
			select {
			case h.queue <- candidate:
			default:
			}
		}
		return pass()
	}
	if wparam != wmKeyDown && wparam != wmSysKeyDown {
		return pass()
	}
	h.pending = nil
	gen := h.generation.Add(1)
	window, _, _ := getForegroundWindowInline.Call()
	if window == 0 || window != h.window {
		h.window = window
		h.matcher.reset()
	}
	if window == 0 || ownWindow(window) {
		h.matcher.reset()
		return pass()
	}
	if key.VK == vkBack {
		h.matcher.reset()
		return pass()
	}
	if key.VK == 0x10 {
		return pass()
	} // Shift may be used in an alias.
	var ch rune
	switch key.VK {
	case vkSpace:
		ch = ' '
	case vkTab:
		ch = '\t'
	case vkReturn:
		ch = '\n'
	default:
		var keys [256]byte
		if ok, _, _ := getKeyboardState.Call(uintptr(unsafe.Pointer(&keys[0]))); ok == 0 {
			h.matcher.reset()
			return pass()
		}
		for _, vk := range []uintptr{0x10, 0x11, 0x12, 0x5B, 0x5C} {
			state, _, _ := getAsyncKeyStateInline.Call(vk)
			if state&0x8000 != 0 {
				keys[vk] |= 0x80
			} else {
				keys[vk] &^= 0x80
			}
		}
		if keys[0x11]&0x80 != 0 || keys[0x12]&0x80 != 0 || keys[0x5B]&0x80 != 0 || keys[0x5C]&0x80 != 0 {
			h.matcher.reset()
			return pass()
		}
		var chars [4]uint16
		thread, _, _ := getWindowProcessID.Call(window, 0)
		layout, _, _ := getKeyboardLayout.Call(thread)
		count, _, _ := toUnicodeEx.Call(uintptr(key.VK), uintptr(key.Scan), uintptr(unsafe.Pointer(&keys[0])), uintptr(unsafe.Pointer(&chars[0])), 4, 0, layout)
		if int32(count) != 1 {
			h.matcher.reset()
			return pass()
		}
		ch = rune(chars[0])
	}
	alias := h.matcher.feed(ch)
	if alias == "" {
		return pass()
	}
	// Space stays in the target. Tab/Enter may move focus before the worker can
	// verify the same control, so they are left untouched in this first build.
	if ch != ' ' {
		return pass()
	}
	var info guiThreadInfo
	info.Size = uint32(unsafe.Sizeof(info))
	// A top-level Electron/WebView window can belong to a different thread
	// than its focused renderer control. Thread 0 asks Windows for the actual
	// foreground input thread instead of assuming the top-level HWND's thread.
	if ok, _, _ := getGUIThreadInfo.Call(0, uintptr(unsafe.Pointer(&info))); ok == 0 || info.Focus == 0 {
		h.status.Store("focus_unavailable")
		return pass()
	}
	h.attempts.Add(1)
	h.status.Store("checking")
	h.pending = &inlineCandidate{alias: alias, window: window, focus: info.Focus, generation: gen}
	return pass()
}

func (h *inlineHook) worker(ready chan<- error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	initialized, _, _ := coInitializeEx.Call(0, 2) // STA; UIA never runs on the hook thread.
	if int32(initialized) < 0 {
		ready <- errors.New("windows UI Automation unavailable")
		return
	}
	defer coUninitialize.Call()
	var automation uintptr
	hr, _, _ := inlineCoCreateInstance.Call(uintptr(unsafe.Pointer(&clsidCUIAutomation)), 0, 1, uintptr(unsafe.Pointer(&iidIUIAutomation)), uintptr(unsafe.Pointer(&automation)))
	if int32(hr) < 0 || automation == 0 {
		ready <- errors.New("windows UI Automation unavailable")
		return
	}
	inlineCOMRelease(automation)
	ready <- nil
	for candidate := range h.queue {
		if h.disabled.Load() {
			continue
		}
		if h.generation.Load() != candidate.generation {
			h.status.Store("input_changed")
			continue
		}
		if !safeInlineTarget(candidate, h.excluded.Load().(map[string]bool)) {
			h.status.Store("field_not_verified")
			continue
		}
		clip, found, err := h.lookup(candidate.alias)
		if err != nil || !found {
			h.status.Store("shortcut_not_found")
			continue
		}
		if h.disabled.Load() || h.generation.Load() != candidate.generation || !sameInlineFocus(candidate) {
			h.status.Store("focus_changed")
			continue
		}
		var sent bool
		switch {
		case len(clip.Items) > 1:
			sent = h.injectInlineSequence(candidate, clip.Items)
		case clip.Type == "image":
			if h.restore == nil || h.restore(clip.ID) != nil || h.disabled.Load() || h.generation.Load() != candidate.generation || !sameInlineFocus(candidate) {
				h.status.Store("image_unavailable")
				continue
			}
			sent = injectInlineImage(candidate.alias)
		case clip.Content != "" && len([]rune(clip.Content)) <= 4000:
			sent = injectInline(candidate.alias, clip.Content)
		default:
			h.status.Store("clip_unavailable")
			continue
		}
		if sent {
			h.expanded.Add(1)
			h.status.Store("sent")
		} else {
			h.status.Store("send_failed")
		}
	}
}

func (h *inlineHook) injectInlineSequence(candidate inlineCandidate, items []InlineItem) bool {
	checkFocus := func() bool {
		return !h.disabled.Load() && h.generation.Load() == candidate.generation && sameInlineFocus(candidate)
	}
	allText := true
	for _, item := range items {
		if item.Type == "image" {
			allText = false
			break
		}
	}
	if allText {
		parts := make([]string, 0, len(items))
		for _, item := range items {
			parts = append(parts, item.Content)
		}
		return injectInline(candidate.alias, strings.Join(parts, " "))
	}
	// Prepare the first image before removing the typed alias. Later images are
	// restored immediately before each paste, using the existing self-write path.
	if items[0].Type == "image" && (h.restore == nil || h.restore(items[0].ID) != nil || !checkFocus()) {
		return false
	}
	if !sendInlineBackspaces(candidate.alias) {
		return false
	}
	for index, item := range items {
		if !checkFocus() {
			return false
		}
		if index > 0 && !sendInlineText(" ") {
			return false
		}
		if item.Type == "image" {
			if index > 0 && (h.restore == nil || h.restore(item.ID) != nil || !checkFocus()) {
				return false
			}
			if !sendInlinePaste() {
				return false
			}
			// Give the target time to consume this clipboard image before replacing it.
			time.Sleep(180 * time.Millisecond)
		} else if !sendInlineText(item.Content) {
			return false
		}
	}
	return true
}

func sendInlineInputs(inputs []keyboardInput) bool {
	if len(inputs) == 0 {
		return true
	}
	sent, _, _ := sendInputProc.Call(uintptr(len(inputs)), uintptr(unsafe.Pointer(&inputs[0])), unsafe.Sizeof(inputs[0]))
	return sent == uintptr(len(inputs))
}

func sendInlineBackspaces(alias string) bool {
	inputs := make([]keyboardInput, 0, (len(alias)+2)*2)
	for range len(alias) + 2 {
		inputs = append(inputs, keyboardInput{Type: 1, VK: vkBack}, keyboardInput{Type: 1, VK: vkBack, Flags: keyEventUp})
	}
	return sendInlineInputs(inputs)
}

func sendInlineText(content string) bool {
	inputs := make([]keyboardInput, 0, len(content)*2)
	for _, unit := range utf16.Encode([]rune(content)) {
		inputs = append(inputs, keyboardInput{Type: 1, Scan: unit, Flags: keyEventUnicode}, keyboardInput{Type: 1, Scan: unit, Flags: keyEventUnicode | keyEventUp})
	}
	return sendInlineInputs(inputs)
}

func sendInlinePaste() bool {
	return sendInlineInputs([]keyboardInput{{Type: 1, VK: 0x11}, {Type: 1, VK: 0x56}, {Type: 1, VK: 0x56, Flags: keyEventUp}, {Type: 1, VK: 0x11, Flags: keyEventUp}})
}

func sameInlineFocus(candidate inlineCandidate) bool {
	window, _, _ := getForegroundWindowInline.Call()
	if window != candidate.window {
		return false
	}
	var info guiThreadInfo
	info.Size = uint32(unsafe.Sizeof(info))
	ok, _, _ := getGUIThreadInfo.Call(0, uintptr(unsafe.Pointer(&info)))
	return ok != 0 && info.Focus == candidate.focus
}

func safeInlineTarget(candidate inlineCandidate, excluded map[string]bool) bool {
	if !sameInlineFocus(candidate) || !defaultInputDesktop() {
		return false
	}
	name := inlineProcessName(candidate.window)
	if name == "" || excluded[name] || strings.Contains(name, "1password") || strings.Contains(name, "bitwarden") || strings.Contains(name, "keepass") || strings.Contains(name, "lastpass") || strings.Contains(name, "dashlane") || strings.Contains(name, "nordpass") || strings.Contains(name, "protonpass") || strings.Contains(name, "keeper") {
		return false
	}
	var class [64]uint16
	getClassNameW.Call(candidate.focus, uintptr(unsafe.Pointer(&class[0])), uintptr(len(class)))
	if strings.EqualFold(syscall.UTF16ToString(class[:]), "Edit") {
		style, _, _ := getWindowLongPtr.Call(candidate.focus, gwlStyle)
		if style&0x20 != 0 {
			return false
		} // ES_PASSWORD
	}
	return focusedUIAEditIsSafe()
}

func defaultInputDesktop() bool {
	desktop, _, _ := openInputDesktop.Call(0, 0, 0x0001) // DESKTOP_READOBJECTS
	if desktop == 0 {
		return false
	}
	defer closeDesktop.Call(desktop)
	var name [64]uint16
	var needed uint32
	ok, _, _ := getUserObjectInformationW.Call(desktop, 2, uintptr(unsafe.Pointer(&name[0])), unsafe.Sizeof(name), uintptr(unsafe.Pointer(&needed)))
	return ok != 0 && strings.EqualFold(syscall.UTF16ToString(name[:]), "Default")
}

func inlineProcessName(window uintptr) string {
	var pid uint32
	getWindowProcessID.Call(window, uintptr(unsafe.Pointer(&pid)))
	if pid == 0 {
		return ""
	}
	process, _, _ := openProcess.Call(0x1000, 0, uintptr(pid)) // PROCESS_QUERY_LIMITED_INFORMATION
	if process == 0 {
		return ""
	}
	defer closeHandleInline.Call(process)
	var path [512]uint16
	size := uint32(len(path))
	ok, _, _ := queryFullProcessImageNameW.Call(process, 0, uintptr(unsafe.Pointer(&path[0])), uintptr(unsafe.Pointer(&size)))
	if ok == 0 {
		return ""
	}
	return strings.ToLower(filepath.Base(syscall.UTF16ToString(path[:size])))
}

var (
	clsidCUIAutomation = syscall.GUID{Data1: 0xff48dba4, Data2: 0x60ef, Data3: 0x4201, Data4: [8]byte{0xaa, 0x87, 0x54, 0x10, 0x3e, 0xef, 0x59, 0x4e}}
	iidIUIAutomation   = syscall.GUID{Data1: 0x30cbe57d, Data2: 0xd9d0, Data3: 0x452a, Data4: [8]byte{0xab, 0x13, 0x7a, 0xc5, 0xac, 0x48, 0x25, 0xee}}
)

func comMethod(object uintptr, index uintptr) uintptr {
	vtbl := *(*uintptr)(unsafe.Pointer(object))
	return *(*uintptr)(unsafe.Pointer(vtbl + index*unsafe.Sizeof(uintptr(0))))
}

func inlineCOMCall(method uintptr, args ...uintptr) uintptr {
	result, _, callErr := syscall.SyscallN(method, args...)
	_ = callErr // COM methods report status through HRESULT, not GetLastError.
	return result
}

func inlineCOMRelease(object uintptr) {
	inlineCOMCall(comMethod(object, 2), object)
}

func inlineElementAriaRole(element uintptr) string {
	var role uintptr
	hr := inlineCOMCall(comMethod(element, 45), element, uintptr(unsafe.Pointer(&role)))
	if int32(hr) < 0 || role == 0 {
		return ""
	}
	defer inlineSysFreeString.Call(role)
	length, _, _ := inlineSysStringLen.Call(role)
	if length == 0 || length > 64 {
		return ""
	}
	return syscall.UTF16ToString(unsafe.Slice((*uint16)(unsafe.Pointer(role)), int(length)))
}

func inlineElementBool(element uintptr, index uintptr) (bool, bool) {
	var value int32
	hr := inlineCOMCall(comMethod(element, index), element, uintptr(unsafe.Pointer(&value)))
	return value != 0, int32(hr) >= 0
}

func focusedUIAEditIsSafe() bool {
	var automation uintptr
	hr, _, _ := inlineCoCreateInstance.Call(uintptr(unsafe.Pointer(&clsidCUIAutomation)), 0, 1, uintptr(unsafe.Pointer(&iidIUIAutomation)), uintptr(unsafe.Pointer(&automation)))
	if int32(hr) < 0 || automation == 0 {
		return false
	}
	defer inlineCOMRelease(automation)
	var focused uintptr
	hr = inlineCOMCall(comMethod(automation, 8), automation, uintptr(unsafe.Pointer(&focused)))
	if int32(hr) < 0 || focused == 0 {
		return false
	}
	defer inlineCOMRelease(focused)
	var kind, password, focusable, hasFocus, enabled int32
	for _, property := range []struct {
		index uintptr
		out   *int32
	}{{21, &kind}, {35, &password}, {27, &focusable}, {26, &hasFocus}, {28, &enabled}} {
		hr = inlineCOMCall(comMethod(focused, property.index), focused, uintptr(unsafe.Pointer(property.out)))
		if int32(hr) < 0 {
			return false
		}
	}
	if password != 0 || focusable == 0 || hasFocus == 0 || enabled == 0 {
		return false
	}
	if kind == 50004 || kind == 50030 { // Edit or Document
		return true
	}
	if inlineEditableRole(inlineElementAriaRole(focused)) {
		return true
	}
	if !inlineCanInheritEditorRole(kind) {
		return false
	}
	// Instagram and WhatsApp Web can put UIA focus on a generic child of a
	// contenteditable composer. Inspect only a short ancestor chain; a known
	// textbox/searchbox parent must itself be enabled, focusable, and not a
	// password field. Unknown editors still abstain.
	var walker uintptr
	hr = inlineCOMCall(comMethod(automation, 16), automation, uintptr(unsafe.Pointer(&walker))) // RawViewWalker
	if int32(hr) < 0 || walker == 0 {
		return false
	}
	defer inlineCOMRelease(walker)
	element := focused
	for range 3 {
		var parent uintptr
		hr = inlineCOMCall(comMethod(walker, 3), walker, element, uintptr(unsafe.Pointer(&parent))) // GetParentElement
		if int32(hr) < 0 || parent == 0 {
			return false
		}
		defer inlineCOMRelease(parent)
		password, ok := inlineElementBool(parent, 35)
		if !ok || password {
			return false
		}
		enabled, ok := inlineElementBool(parent, 28)
		if !ok || !enabled {
			return false
		}
		var parentKind int32
		kindOK := inlineCOMCall(comMethod(parent, 21), parent, uintptr(unsafe.Pointer(&parentKind)))
		if int32(kindOK) < 0 {
			return false
		}
		if parentKind == 50004 || inlineEditableRole(inlineElementAriaRole(parent)) {
			focusable, ok := inlineElementBool(parent, 27)
			return ok && focusable
		}
		element = parent
	}
	return false
}

func injectInline(alias, content string) bool {
	inputs := make([]keyboardInput, 0, (len(alias)+2)*2+len(content)*4)
	for range len(alias) + 2 {
		inputs = append(inputs, keyboardInput{Type: 1, VK: vkBack}, keyboardInput{Type: 1, VK: vkBack, Flags: keyEventUp})
	}
	for _, unit := range utf16.Encode([]rune(content)) {
		inputs = append(inputs, keyboardInput{Type: 1, Scan: unit, Flags: keyEventUnicode}, keyboardInput{Type: 1, Scan: unit, Flags: keyEventUnicode | keyEventUp})
	}
	inputs = append(inputs, keyboardInput{Type: 1, VK: vkSpace}, keyboardInput{Type: 1, VK: vkSpace, Flags: keyEventUp})
	return sendInlineInputs(inputs)
}

func injectInlineImage(alias string) bool {
	inputs := make([]keyboardInput, 0, (len(alias)+2)*2+4)
	for range len(alias) + 2 {
		inputs = append(inputs, keyboardInput{Type: 1, VK: vkBack}, keyboardInput{Type: 1, VK: vkBack, Flags: keyEventUp})
	}
	inputs = append(inputs, keyboardInput{Type: 1, VK: 0x11}, keyboardInput{Type: 1, VK: 0x56}, keyboardInput{Type: 1, VK: 0x56, Flags: keyEventUp}, keyboardInput{Type: 1, VK: 0x11, Flags: keyEventUp})
	return sendInlineInputs(inputs)
}

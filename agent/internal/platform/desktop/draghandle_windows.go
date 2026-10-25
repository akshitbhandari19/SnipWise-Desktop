//go:build windows

package desktop

// The drag handle makes image drag-out work in every app.
//
// Apps such as Figma, Canva, ChatGPT, Claude and every browser take a dropped
// image as a real file (CF_HDROP). A drag that starts inside WebView2 cannot
// offer one: Chromium only exports a virtual file that Explorer understands,
// and a host OLE drag cannot take over a press the WebView's browser process
// already owns (it loses the mouse after one poll; see PROJECT.md §14 row 25).
//
// So when the pointer rests on an image preview, the page asks the host to
// place this nearly invisible layered window exactly over that preview. The
// press then lands on a window this process owns, and DoDragDrop runs the
// ordinary Windows drag loop with PNG, DIB and a real .png file. A press that
// does not move is handed back to the page as a click or double-click, so the
// card still selects and copies as before.

import (
	"image"
	"image/color"
	"log/slog"
	"math"
	"runtime"
	"sync/atomic"
	"syscall"
	"time"
	"unsafe"

	"github.com/snipwise/agent/internal/platform"
)

const (
	wmHandleShow     = 0x8030
	wmHandleHide     = 0x8031
	wmMouseLeave     = 0x02A3
	wmMouseWheel     = 0x020A
	wmSetCursor      = 0x0020
	wmCaptureChanged = 0x0215
	tmeLeave         = 0x00000002
	idcHand          = 32649
	gwlpHwndParent   = ^uintptr(7) // GWLP_HWNDPARENT (-8)
	handleDragSlop   = 4
)

var (
	handleClassName    = utf16Ptr("SnipWiseDragHandle")
	handleProc         = syscall.NewCallback(dragHandleWindowProc)
	trackMouseEvent    = user32.NewProc("TrackMouseEvent")
	loadCursorW        = user32.NewProc("LoadCursorW")
	setCursorProc      = user32.NewProc("SetCursor")
	clientToScreen     = user32.NewProc("ClientToScreen")
	getDoubleClickTime = user32.NewProc("GetDoubleClickTime")
	handleCurrent      atomic.Pointer[dragHandle]
)

type trackMouseEventInfo struct {
	Size      uint32
	Flags     uint32
	Track     uintptr
	HoverTime uint32
	_         uint32
}

// handlePlacement is one request from the page: which clip, over which window.
type handlePlacement struct {
	owner   uintptr
	surface string
	id      string
	bounds  rect // screen pixels
}

// dragHandle lives on its own OLE thread so DoDragDrop never blocks a WebView.
type dragHandle struct {
	hwnd    atomic.Uintptr
	pending atomic.Pointer[handlePlacement]
	payload func(id string) (platform.DragPayload, error)
	click   func(surface, id string, double bool)

	// Fields below belong to the handle's thread.
	current   handlePlacement
	pressed   bool
	press     point
	tracking  bool
	lastClick time.Time
}

func newDragHandle(payload func(string) (platform.DragPayload, error), click func(string, string, bool)) *dragHandle {
	h := &dragHandle{payload: payload, click: click}
	ready := make(chan struct{})
	go func() {
		// Never unlock: when this goroutine ends, Go retires the OS thread
		// with it, so no pooled thread inherits this thread's OLE state.
		runtime.LockOSThread()
		if err := initOLEThread(); err != nil {
			slog.Warn("drag handle unavailable", slog.Any("err", err))
			close(ready)
			return
		}
		defer oleUninitializeProc.Call()
		instance, _, _ := getModuleHandleW.Call(0)
		class := wndClass{WndProc: handleProc, Instance: instance, ClassName: handleClassName}
		registerClassW.Call(uintptr(unsafe.Pointer(&class)))
		hwnd, _, _ := createWindowExW.Call(wsExTool|wsExTopmost|wsExNoActivate|wsExLayered,
			uintptr(unsafe.Pointer(handleClassName)), uintptr(unsafe.Pointer(handleClassName)), wsPopup,
			0, 0, 1, 1, 0, 0, instance, 0)
		h.hwnd.Store(hwnd)
		if hwnd != 0 {
			handleCurrent.Store(h)
		} else {
			slog.Warn("drag handle window could not be created")
		}
		close(ready)
		if hwnd == 0 {
			return
		}
		var msg message
		for {
			result, _, _ := getMessage.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if result == 0 || result == ^uintptr(0) {
				break
			}
			translateMessage.Call(uintptr(unsafe.Pointer(&msg)))
			dispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
		}
		handleCurrent.CompareAndSwap(h, nil)
	}()
	<-ready
	if h.hwnd.Load() == 0 {
		return nil
	}
	return h
}

func (h *dragHandle) show(placement handlePlacement) {
	if hwnd := h.hwnd.Load(); hwnd != 0 {
		h.pending.Store(&placement)
		postMessageW.Call(hwnd, wmHandleShow, 0, 0)
	}
}

func (h *dragHandle) hide() {
	if hwnd := h.hwnd.Load(); hwnd != 0 {
		postMessageW.Call(hwnd, wmHandleHide, 0, 0)
	}
}

func (h *dragHandle) close() {
	if hwnd := h.hwnd.Swap(0); hwnd != 0 {
		postMessageW.Call(hwnd, wmClose, 0, 0)
	}
}

// handleImage is almost fully transparent (alpha 1 keeps it hit-testable)
// with a small grip badge in the corner so the preview reads as draggable.
func handleImage(width, height int, scale float64) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for i := 3; i < len(img.Pix); i += 4 {
		img.Pix[i] = 1
	}
	s := func(v float64) float64 { return v * scale }
	bw, bh := s(26), s(20)
	x1, y1 := float64(width)-s(8), float64(height)-s(8)
	x0, y0 := x1-bw, y1-bh
	if x0 < 0 || y0 < 0 {
		return img
	}
	paint(img, func(x, y float64) float64 { return roundedRectDistance(x, y, x0, y0, x1, y1, s(6)) }, color.NRGBA{0x1C, 0x1D, 0x20, 0xD8}, true)
	dot := math.Max(s(1.4), 1)
	for row := 0; row < 2; row++ {
		for col := 0; col < 3; col++ {
			cx := x0 + bw/2 + float64(col-1)*s(5)
			cy := y0 + bh/2 + (float64(row)-0.5)*s(5)
			paint(img, func(x, y float64) float64 { return math.Hypot(x-cx, y-cy) - dot }, color.NRGBA{0xFF, 0xFF, 0xFF, 0xF0}, true)
		}
	}
	return img
}

func (h *dragHandle) place(hwnd uintptr, placement handlePlacement) {
	h.current = placement
	h.pressed = false
	b := placement.bounds
	width, height := int(b.Right-b.Left), int(b.Bottom-b.Top)
	if width < 8 || height < 8 {
		showWindow.Call(hwnd, swHide)
		return
	}
	dpi, _, _ := getDpiForWindow.Call(placement.owner)
	scale := 1.0
	if dpi > 0 {
		scale = float64(dpi) / 96
	}
	presentLayered(hwnd, handleImage(width, height, scale), b.Left, b.Top, 255)
	// Topmost like the dock: an owned window of a topmost owner can otherwise
	// land beneath it, and the press would fall through to the page. The
	// handle only shows under the pointer over a visible card.
	setWindowPos.Call(hwnd, hwndTopmost, uintptr(b.Left), uintptr(b.Top), 0, 0, swpNoSize|swpNoActivate|swpShowWindow)
	h.tracking = false
}

func (h *dragHandle) startDrag(hwnd uintptr) {
	placement := h.current
	showWindow.Call(hwnd, swHide)
	if h.payload == nil {
		return
	}
	payload, err := h.payload(placement.id)
	if err != nil {
		return
	}
	// This thread received the press, so OLE sees the button and keeps the mouse.
	if err := runSnipDrag(payload); err != nil {
		slog.Warn("image drag failed", slog.Any("err", err))
	}
}

func dragHandleWindowProc(hwnd uintptr, msg uint32, wparam, lparam uintptr) uintptr {
	h := handleCurrent.Load()
	if h == nil || h.hwnd.Load() != hwnd {
		if msg == wmDestroy {
			postQuitMessage.Call(0)
			return 0
		}
		result, _, _ := defWindowProcW.Call(hwnd, uintptr(msg), wparam, lparam)
		return result
	}
	switch msg {
	case wmHandleShow:
		if placement := h.pending.Swap(nil); placement != nil {
			h.place(hwnd, *placement)
		}
		return 0
	case wmHandleHide:
		if !h.pressed {
			showWindow.Call(hwnd, swHide)
		}
		return 0
	case wmMouseActivate:
		return maNoActivate
	case wmSetCursor:
		cursor, _, _ := loadCursorW.Call(0, idcHand)
		setCursorProc.Call(cursor)
		return 1
	case wmMouseMove:
		if !h.tracking {
			info := trackMouseEventInfo{Size: uint32(unsafe.Sizeof(trackMouseEventInfo{})), Flags: tmeLeave, Track: hwnd}
			trackMouseEvent.Call(uintptr(unsafe.Pointer(&info)))
			h.tracking = true
		}
		if h.pressed {
			var at point
			getCursorPos.Call(uintptr(unsafe.Pointer(&at)))
			if abs32(at.X-h.press.X) > handleDragSlop || abs32(at.Y-h.press.Y) > handleDragSlop {
				h.pressed = false
				releaseCapture.Call()
				h.startDrag(hwnd)
			}
		}
		return 0
	case wmLButtonDown, wmLButtonDblclk:
		h.pressed = true
		getCursorPos.Call(uintptr(unsafe.Pointer(&h.press)))
		setCapture.Call(hwnd)
		return 0
	case wmLButtonUp:
		if !h.pressed {
			return 0
		}
		h.pressed = false
		releaseCapture.Call()
		interval, _, _ := getDoubleClickTime.Call()
		double := time.Since(h.lastClick) < time.Duration(interval)*time.Millisecond
		h.lastClick = time.Now()
		if double {
			h.lastClick = time.Time{}
		}
		if h.click != nil {
			current := h.current
			go h.click(current.surface, current.id, double)
		}
		return 0
	case wmCaptureChanged:
		h.pressed = false
		return 0
	case wmMouseLeave:
		h.tracking = false
		if !h.pressed {
			showWindow.Call(hwnd, swHide)
		}
		return 0
	case wmMouseWheel:
		// Scrolling moves the card away from the handle: step aside so the
		// next wheel tick reaches the page.
		showWindow.Call(hwnd, swHide)
		return 0
	case wmDestroy:
		postQuitMessage.Call(0)
		return 0
	}
	result, _, _ := defWindowProcW.Call(hwnd, uintptr(msg), wparam, lparam)
	return result
}

func abs32(v int32) int32 {
	if v < 0 {
		return -v
	}
	return v
}

// ShowDragHandle places the image drag handle over a preview. The rectangle
// is in CSS pixels of the surface's page; the host converts it to screen
// pixels with the window's DPI, so the page never needs screen geometry.
func (h *Host) ShowDragHandle(surface, id string, x, y, width, height float64) error {
	h.mu.Lock()
	handle := h.handle
	var hwnd uintptr
	switch surface {
	case "shelf":
		if h.view != nil {
			hwnd = uintptr(h.view.Window())
		}
	case "dashboard":
		if h.dashboard != nil {
			hwnd = uintptr(h.dashboard.Window())
		}
	}
	h.mu.Unlock()
	if handle == nil || hwnd == 0 {
		return platform.ErrUnsupported
	}
	origin := point{}
	clientToScreen.Call(hwnd, uintptr(unsafe.Pointer(&origin)))
	dpi, _, _ := getDpiForWindow.Call(hwnd)
	scale := 1.0
	if dpi > 0 {
		scale = float64(dpi) / 96
	}
	px := func(v float64) int32 { return int32(math.Round(v * scale)) }
	handle.show(handlePlacement{owner: hwnd, surface: surface, id: id, bounds: rect{
		Left: origin.X + px(x), Top: origin.Y + px(y), Right: origin.X + px(x+width), Bottom: origin.Y + px(y+height),
	}})
	return nil
}

// HideDragHandle removes the handle, for example when the page scrolls.
func (h *Host) HideDragHandle() {
	h.mu.Lock()
	handle := h.handle
	h.mu.Unlock()
	if handle != nil {
		handle.hide()
	}
}

// SetDragHandle supplies the image payload loader and the click callback.
// Call before Run.
func (h *Host) SetDragHandle(payload func(id string) (platform.DragPayload, error), click func(surface, id string, double bool)) {
	h.handlePayload, h.handleClick = payload, click
}

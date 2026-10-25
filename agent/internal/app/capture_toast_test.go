package app

import (
	"context"
	"testing"

	"github.com/snipwise/agent/internal/platform"
	"github.com/snipwise/pkg/snipmodel"
)

type notification struct {
	title string
	body  string
}

type recordingTray struct {
	notifications []notification
}

func (*recordingTray) Show(context.Context) error        { return nil }
func (*recordingTray) Hide() error                       { return nil }
func (*recordingTray) SetTitle(string) error             { return nil }
func (*recordingTray) SetMenu([]platform.MenuItem) error { return nil }
func (*recordingTray) Quit() <-chan struct{}             { return make(chan struct{}) }
func (*recordingTray) OnMenuItem(string, func()) error   { return nil }
func (t *recordingTray) Notify(title, body string) error {
	t.notifications = append(t.notifications, notification{title, body})
	return nil
}

func TestCopyToastOnlyWhenAgentWindowsHidden(t *testing.T) {
	tray := &recordingTray{}
	a := New(Config{}, nil, tray, nil)

	a.OnSnipStored(snipmodel.SnipTypeText)
	a.OnSnipStored(snipmodel.SnipTypeText)
	if got := len(tray.notifications); got != 2 {
		t.Fatalf("background saves should each notify: got %d, want 2", got)
	}
	if got := tray.notifications[0]; got.title != "Text saved" || got.body != "Kept privately on this device" {
		t.Fatalf("notification must be generic, got %#v", got)
	}

	a.SetWindowVisible(platform.WindowPopup, true)
	a.OnSnipStored(snipmodel.SnipTypeText)
	a.SetWindowVisible(platform.WindowPopup, false)
	a.SetWindowVisible(platform.WindowMain, true)
	a.OnSnipStored(snipmodel.SnipTypeText)
	if got := len(tray.notifications); got != 2 {
		t.Fatalf("visible UI should suppress OS toasts: got %d", got)
	}

	a.SetWindowVisible(platform.WindowMain, false)
	a.OnSnipStored(snipmodel.SnipTypeText)
	if got := len(tray.notifications); got != 3 {
		t.Fatalf("hiding both windows should resume toasts: got %d, want 3", got)
	}
	a.OnRecognizedCopy()
	if got := len(tray.notifications); got != 4 {
		t.Fatalf("repeated guarded copy should notify: got %d, want 4", got)
	}
}

func TestCopyToastPreferenceAndUnavailableTray(t *testing.T) {
	tray := &recordingTray{}
	a := New(Config{}, nil, tray, nil)
	a.SetCopyToastsEnabled(false)
	a.OnSnipStored(snipmodel.SnipTypeText)
	if got := len(tray.notifications); got != 0 {
		t.Fatalf("disabled copy toasts should not notify: got %d", got)
	}

	// Headless tests and unsupported systems still accept a stored snip.
	New(Config{}, nil, nil, nil).OnSnipStored(snipmodel.SnipTypeText)
}

type speakingTray struct {
	recordingTray
	said    []notification
	present bool
}

func (t *speakingTray) Say(title, body string) bool {
	if !t.present {
		return false
	}
	t.said = append(t.said, notification{title, body})
	return true
}

func TestCompanionSpeaksEvenWhileWindowsAreOpen(t *testing.T) {
	tray := &speakingTray{present: true}
	a := New(Config{}, nil, tray, nil)
	a.SetWindowVisible(platform.WindowMain, true)

	a.OnSnipStored(snipmodel.SnipTypeImage)
	if len(tray.said) != 1 || tray.said[0].title != "Image saved" {
		t.Fatalf("pal should speak while the Dashboard is open, got %#v", tray.said)
	}
	if len(tray.notifications) != 0 {
		t.Fatalf("the toast must not double up with the pal, got %#v", tray.notifications)
	}

	tray.present = false
	a.OnSnipStored(snipmodel.SnipTypeText)
	if len(tray.notifications) != 0 {
		t.Fatal("with the pal off and a window open, no toast should appear")
	}
	a.SetWindowVisible(platform.WindowMain, false)
	a.OnSnipStored(snipmodel.SnipTypeText)
	if len(tray.notifications) != 1 {
		t.Fatalf("with the pal off and windows hidden, the toast is the fallback, got %d", len(tray.notifications))
	}
}

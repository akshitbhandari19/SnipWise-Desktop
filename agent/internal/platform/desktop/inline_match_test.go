package desktop

import (
	"strings"
	"testing"
)

func TestInlineMatcherBoundariesAndReset(t *testing.T) {
	var m inlineMatcher
	for _, ch := range ";Design_2 " {
		if got := m.feed(ch); ch == ' ' && got != "design_2" {
			t.Fatalf("match=%q", got)
		}
	}
	for _, ch := range ";unknown" {
		m.feed(ch)
	}
	m.reset() // focus moved before the boundary
	if got := m.feed(' '); got != "" {
		t.Fatalf("stale match=%q", got)
	}
	for _, ch := range ";too.long " {
		if got := m.feed(ch); got != "" {
			t.Fatalf("invalid alias matched: %q", got)
		}
	}
	for _, ch := range ";" + strings.Repeat("a", 33) + " " {
		if got := m.feed(ch); got != "" {
			t.Fatalf("oversize alias matched: %q", got)
		}
	}
}

func TestInlineEditableRoleAndSafeChildTypes(t *testing.T) {
	for _, role := range []string{"textbox", "searchbox", "generic textbox"} {
		if !inlineEditableRole(role) {
			t.Fatalf("editable role %q rejected", role)
		}
	}
	for _, role := range []string{"", "button", "password", "generic", "textbox-button"} {
		if inlineEditableRole(role) {
			t.Fatalf("non-editor role %q accepted", role)
		}
	}
	if !inlineCanInheritEditorRole(50033) || inlineCanInheritEditorRole(50000) || inlineCanInheritEditorRole(50004) {
		t.Fatal("editor child type whitelist changed")
	}
}

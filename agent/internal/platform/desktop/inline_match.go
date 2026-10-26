package desktop

import "strings"

// InlineStatus contains only eligibility codes and counts. No alias, clip,
// window title, or process name is retained for diagnostics.
type InlineStatus struct {
	State    string `json:"state"`
	Reason   string `json:"reason"`
	Attempts uint64 `json:"attempts"`
	Expanded uint64 `json:"expanded"`
}

// InlineClip is the local lookup result passed to the Windows expansion worker.
type InlineClip struct {
	ID      string
	Type    string
	Content string
	Items   []InlineItem
}

type InlineItem struct {
	ID      string
	Type    string
	Content string
}

// inlineMatcher keeps only a possible ;alias, never arbitrary typed text.
// It belongs to the keyboard hook thread and is reset on focus/edit changes.
type inlineMatcher struct{ alias []byte }

func (m *inlineMatcher) reset() { m.alias = m.alias[:0] }

func (m *inlineMatcher) feed(ch rune) string {
	if ch == ';' {
		m.alias = append(m.alias[:0], ';')
		return ""
	}
	if ch == ' ' || ch == '\t' || ch == '\n' {
		var match string
		if len(m.alias) > 1 {
			match = string(m.alias[1:])
		}
		m.reset()
		return match
	}
	if len(m.alias) == 0 {
		return ""
	}
	if ch >= 'A' && ch <= 'Z' {
		ch += 'a' - 'A'
	}
	if (ch >= 'a' && ch <= 'z' || ch >= '0' && ch <= '9' || ch == '_' || ch == '-') && len(m.alias) <= 32 {
		m.alias = append(m.alias, byte(ch))
		return ""
	}
	m.reset()
	return ""
}

// UI Automation may report multiple ARIA roles for one browser element.
func inlineEditableRole(role string) bool {
	for _, name := range strings.Fields(strings.ToLower(role)) {
		if name == "textbox" || name == "searchbox" {
			return true
		}
	}
	return false
}

// A rich editor can focus a generic child node instead of its textbox parent.
// Buttons, password fields, and other controls must not inherit editability.
func inlineCanInheritEditorRole(kind int32) bool {
	switch kind {
	case 50020, 50025, 50026, 50033: // Text, Custom, Group, Pane
		return true
	default:
		return false
	}
}

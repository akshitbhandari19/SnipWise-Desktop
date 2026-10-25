package ipc

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/google/uuid"

	"github.com/snipwise/agent/internal/cloud"
	"github.com/snipwise/agent/internal/store"
)

func (s *Server) runSync(w http.ResponseWriter, r *http.Request) {
	if s.cloud == nil {
		http.Error(w, "sync is not configured", http.StatusServiceUnavailable)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 256)
	var body struct {
		FolderID string `json:"folderId"`
		SnipID   string `json:"snipId"`
	}
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		http.Error(w, "invalid sync request", http.StatusBadRequest)
		return
	}
	var extra any
	if decoder.Decode(&extra) != io.EOF {
		http.Error(w, "invalid sync request", http.StatusBadRequest)
		return
	}
	var scope cloud.Scope
	if body.FolderID != "" && body.SnipID != "" {
		http.Error(w, "choose a folder or a clip, not both", http.StatusBadRequest)
		return
	}
	if body.FolderID != "" {
		id, err := uuid.Parse(body.FolderID)
		if err != nil {
			http.Error(w, "invalid folder", http.StatusBadRequest)
			return
		}
		scope.Folder = &id
	}
	if body.SnipID != "" {
		id, err := uuid.Parse(body.SnipID)
		if err != nil {
			http.Error(w, "invalid clip", http.StatusBadRequest)
			return
		}
		scope.Snip = &id
	}
	result, err := s.cloud.Run(r.Context(), scope)
	if errors.Is(err, store.ErrNotFound) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	writeLocalJSON(w, result)
}

// syncStatus feeds the always-visible sync indicator. It never contacts the
// network, so it is cheap to poll.
func (s *Server) syncStatus(w http.ResponseWriter, r *http.Request) {
	status, err := s.store.GetSyncStatus(r.Context())
	if err != nil {
		http.Error(w, "could not read sync status", http.StatusInternalServerError)
		return
	}
	writeLocalJSON(w, struct {
		store.SyncStatus
		Running bool `json:"running"`
	}{status, s.cloud != nil && s.cloud.Running()})
}

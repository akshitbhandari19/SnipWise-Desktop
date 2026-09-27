// Command api is Snipwise's control plane.
//
// It answers questions about identity, devices, entitlements and billing. It
// does not proxy clipboard data: ops and blobs move device to object store to
// device, and this process is only ever asked whether a user is allowed to do
// something. See PROJECT.md §4.2 before adding any endpoint that carries user
// content.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/snipwise/api/internal/httpapi"
)

// version is stamped by the release pipeline.
var version = "dev"

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(log)

	addr := env("SNIPWISE_ADDR", ":8080")
	shutdownGrace := 15 * time.Second

	srv := &http.Server{
		Addr:              addr,
		Handler:           httpapi.New(httpapi.Deps{Log: log, Version: version}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Info("api listening", slog.String("addr", addr), slog.String("version", version))
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("api failed", slog.Any("err", err))
			stop()
		}
	}()

	<-ctx.Done()
	log.Info("api shutting down", slog.Duration("grace", shutdownGrace))

	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownGrace)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Error("graceful shutdown failed", slog.Any("err", err))
	}
}

func env(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

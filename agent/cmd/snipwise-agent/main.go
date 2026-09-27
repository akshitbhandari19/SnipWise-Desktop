// Command snipwise-agent is the Snipwise desktop process.
//
// It runs in the user's interactive login session, never as a Windows service
// and never as a launchd system daemon: Session 0 has a clipboard the user
// never sees, so a service-hosted agent would be invisible by construction.
// See PROJECT.md §4.4 and the Agent run rule in AGENTS.md.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/snipwise/agent/internal/app"
)

func main() {
	// os.Exit lives here, not in run, so that run's defers have already
	// executed by the time we bail out. Calling os.Exit from inside run would
	// skip `defer stop()` and leave the default signal handler unrestored.
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "snipwise-agent: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	log := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{
		// Capture-path chatter is Debug and must not be on by default: the
		// watcher fires constantly and would drown everything else.
		Level: slog.LevelInfo,
	}))

	// SIGINT/SIGTERM cancel the context so Run can release hotkeys and flush
	// the op log before exiting. os.Exit in a signal handler would skip that.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	a := app.New(app.Config{}, log, nil, nil)
	if err := a.Run(ctx); err != nil && !isExpectedShutdown(err) {
		log.Error("agent exited with an error", slog.Any("err", err))
		return err
	}
	return nil
}

// isExpectedShutdown reports whether err is just the ordinary end of the
// process. errors.Is rather than == : App.Run returns the context error
// directly today, but a wrapped context.Canceled is still a clean shutdown and
// treating it as a crash would show the user an error dialog on every quit.
func isExpectedShutdown(err error) bool {
	return errors.Is(err, context.Canceled) || os.IsTimeout(err)
}

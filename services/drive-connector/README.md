# Drive Connector Service (placeholder)

## Responsibility (future)

- Google OAuth callback
- Token refresh
- Upload/download Drive sync files
- Drive provider abstraction (Google Drive appDataFolder)

## Privacy

Snipwise will only request access to a single hidden app-data folder in
Google Drive. It will NOT scan, index, or read any of the user's personal
Drive files. See PRD §13 for the full privacy strategy.

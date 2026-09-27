# Snipwise Docker Infrastructure

## Quick start

```bash
# Start Postgres + Redis (default profile)
docker compose -f infra/docker/docker-compose.yml up -d

# Add Floci (local AWS emulation)
docker compose -f infra/docker/docker-compose.yml --profile aws-local up -d

# Stop everything
docker compose -f infra/docker/docker-compose.yml down
```

## Services

| Service | Port | Purpose |
|---------|------|---------|
| Postgres 16 | 5432 | Database for auth-service, sync-service |
| Redis 7 | 6379 | Cache / queue backend |
| Floci | 4566 | Local AWS emulation (optional, `aws-local` profile) |

> These services are NOT required for the desktop app. The desktop app uses
> SQLite locally and works fully offline. These containers exist for future
> backend integration testing.

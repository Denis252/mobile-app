# ПУТЬ API

Node.js / Express / TypeScript API with PostgreSQL.

## Requirements

- Node.js 22 LTS
- PostgreSQL 15+
- npm

## Local setup

1. Create a PostgreSQL database.
2. Run `schema.sql` to create the users table.
3. Copy `.env.example` to `.env`.
4. Set `DATABASE_URL` and a private `JWT_SECRET` of at least 32 characters.
5. Install and start:

```bash
npm install
npm run dev
```

The API listens on port 3000 by default. Check `GET http://localhost:3000/api/health`.

Daily entries, progress, and app settings tables are created by the server at startup.

## Routes

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/users/me`
- `PATCH /api/users/me`
- `GET /api/daily/:date`
- `PUT /api/daily/:date`
- `GET /api/daily?from=YYYY-MM-DD&to=YYYY-MM-DD` (maximum 10 years per request)
- `GET /api/progress`
- `PUT /api/progress`
- `GET /api/app-data`
- `PUT /api/app-data`

Protected routes require `Authorization: Bearer <accessToken>`.

## Security and operations

- Passwords are hashed with bcrypt (12 rounds); plaintext passwords are never stored.
- Access tokens use HS256 and expire after 7 days by default.
- Auth endpoints are rate limited; request bodies are validated and size limited.
- Configure `CORS_ORIGIN` for trusted browser origins when needed.
- Use HTTPS and a strong secret in production.
- Never commit `.env`, database credentials, tokens, or private keys.

Before public launch, add password recovery, token renewal/revocation strategy, automated API integration tests, monitoring/alerting, documented data deletion, and verified database backups.

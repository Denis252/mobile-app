# ПУТЬ API

Node.js / Express / TypeScript API with PostgreSQL.

## Requirements

- Node.js 22.13+ (Node 26 is also supported by the project)
- PostgreSQL 15+
- npm

## Local setup

1. Create a PostgreSQL database named `putpath`.
2. Run `schema.sql` against that database (for example, in pgAdmin's Query Tool).
3. Copy `.env.example` to `.env`.
4. Set `DATABASE_URL` to your PostgreSQL connection string.
5. Set `JWT_SECRET` to a random secret of at least 32 characters. Do not commit `.env`.
6. Install and start the API:

```bash
npm install
npm run dev
```

The API listens on port 3000 by default. Check `GET http://localhost:3000/api/health`.

## Endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/users/me` (Bearer token required)
- `PATCH /api/users/me` (Bearer token required)

## Notes

- Passwords are hashed with bcrypt (12 rounds); plaintext passwords are never stored.
- Access tokens are signed with HS256 and expire after 7 days by default.
- Auth endpoints are rate limited; request bodies are size limited and validated.
- Use HTTPS and a strong secret in production. Configure `CORS_ORIGIN` to your trusted web origins if a browser client is used.
- This is an initial API foundation. Add automated tests, password reset, refresh-token rotation, monitoring, backups and production deployment configuration before public launch.

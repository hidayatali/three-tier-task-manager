# Taskspace — Three-Tier Task Manager

A learning project demonstrating a three-tier web application:

1. **Presentation tier:** React + Vite, served by Nginx.
2. **Application tier:** Node.js + Express REST API.
3. **Data tier:** MySQL 8.4.

Features:
- Account registration and login
- Logout and session restoration
- Password hashing with bcrypt
- HTTP-only JWT session cookie
- Per-user task isolation
- Create, read, update and delete tasks
- Task status, due date and dashboard summary
- Docker Compose deployment

## Requirements

- Docker Engine
- Docker Compose plugin

## Run locally with Docker Compose

```bash
cp .env.example .env
```

Edit `.env` and replace all three placeholder values with strong unique secrets. Do not commit `.env`.

Start the stack:

```bash
docker compose up -d --build
```

Check containers and logs:

```bash
docker compose ps
docker compose logs -f backend
```

Open:

- Web application: http://localhost:8080
- API health check: http://localhost:8080/api/health

Register an account, log in, then create and manage tasks. Each account sees only its own tasks.

## Stop

```bash
docker compose down
```

This preserves the named MySQL volume.

To remove the database volume as well (DESTRUCTIVE — deletes all app data):

```bash
docker compose down -v
```

## GitHub setup

Create an empty repository in your personal GitHub account. From this project folder:

```bash
git init
git add .
git status
```

Confirm `.env` is not listed. Then:

```bash
git commit -m "Initial three-tier task manager"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Never commit `.env`, passwords, JWT secrets, database dumps containing personal data, or production credentials.

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Clear session cookie |
| GET | `/api/auth/me` | Current logged-in user |
| GET | `/api/tasks` | List current user's tasks |
| POST | `/api/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update own task |
| DELETE | `/api/tasks/:id` | Delete own task |
| GET | `/api/health` | API and DB health |

## Security and production notes

This is a learning starter, not a production security certification.

- Use HTTPS in any public deployment and set `COOKIE_SECURE=true`.
- Use strong unique secrets and a secret manager in production.
- Configure rate limiting, monitoring, backups, dependency scanning and log retention for your environment.
- Add CSRF protection before expanding cookie-authenticated state-changing endpoints to a broader threat model. SameSite=Lax is a useful baseline, not a complete CSRF strategy.
- Add email verification, password reset, account recovery and audit logging before real users depend on it.
- Review the MySQL initialization script before first startup. Docker's MySQL init scripts run only when the data directory is initialized for the first time.
- JWT logout clears the browser cookie; a copied token remains valid until expiry. For immediate server-side revocation, add a session table or token-version strategy.
- Set `COOKIE_SECURE=true` only when the app is served over HTTPS. The Compose example uses HTTP for local lab use.
- The example intentionally keeps MySQL and the API unexposed to the host; only Nginx publishes port 8080.

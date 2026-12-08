# Ruang Kanban

Kanban board built with Next.js, Hono, Neon Postgres, Drizzle ORM, and Better Auth. Each account can only read and change its own tasks.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set:
   - `DATABASE_URL` to your Neon PostgreSQL connection string.
   - `BETTER_AUTH_SECRET` to a random secret of at least 32 characters.
   - `BETTER_AUTH_URL` to the app origin, such as `http://localhost:3000`.
3. Create or update the database tables with `npm run db:push`.
4. Start the app with `npm run dev`.

The first account can be registered from the sign-in screen. Passwords must contain at least 8 characters. If this browser has tasks saved by an older version of the app, they are imported into the signed-in account after the first successful load.

## Checks

- `npm run lint`
- `npm run build`

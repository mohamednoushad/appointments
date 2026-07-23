# Appointments — generic resource-booking engine (warehouse dock scheduling v1)

Book time slots on a limited resource (a warehouse dock today; a barber chair
tomorrow) based on configurable weekly hours, date-specific closures, and
existing bookings.

## Stack
Node.js + Express, vanilla HTML/CSS/JS (no build step), PostgreSQL (via Docker Compose),
session-based auth (`express-session` + `bcrypt`).

## First-time setup

```bash
cp .env.example .env      # edit values, especially TZ (business timezone) and SESSION_SECRET
npm install
npm run dev                # starts Postgres (via Docker) AND the server — http://localhost:3000
npm run create-admin -- admin@example.com yourpassword "Admin Name"
```

## Everyday use
- `npm run dev` — the one command for local dev: it runs `docker compose up -d`
  automatically (via the `predev` npm hook) before starting the server with
  auto-restart on file changes. `npm start` does the same Docker step before
  running the server once (no auto-restart), for a more production-like run.
- `docker compose down` — stop the database when you're done (data persists in
  a Docker volume, so it's still there next time you run `npm run dev`)
- Re-apply `schema.sql` after editing it: `docker compose exec -T db psql -U $DB_USER -d $DB_NAME < schema.sql`
  (all statements use `IF NOT EXISTS`, safe to re-run)

## Pages
- `/` — landing page with links to everything below
- `/board.html` — public, no-login "today's schedule" board (auto-refreshes)
- `/grower/register.html`, `/grower/login.html` — grower accounts
- `/grower/book.html` — pick a dock + date, see open slots, book one
- `/grower/my-bookings.html` — view/cancel your own bookings
- `/admin/login.html` — admin login (admin accounts only via `npm run create-admin`)
- `/admin/dashboard.html` — add docks, set weekly hours, add closures/exceptions
- `/admin/appointments.html` — view all bookings, check in / cancel / mark no-show

## How availability is computed
`server/services/availabilityEngine.js` is the one place that knows how to turn
"weekly hours + exceptions + existing bookings" into a list of open slots. It's
deliberately generic (no dock-specific logic) so a future second use case (e.g.
a barber shop) only needs new `resources` rows and relabeled pages — not a
rewrite of the engine.

## Data model
`users` (role: grower/admin) · `resources` (the bookable thing) ·
`availability_rules` (recurring weekly hours) · `availability_exceptions`
(date-specific closures/overrides) · `appointments` (a booking, with status
booked → checked_in → completed, or cancelled/no_show). A Postgres exclusion
constraint prevents double-booking a resource even under concurrent requests.

## Notes / known v1 limits
- Single business/tenant per deployment — no multi-tenant org switching.
- One business timezone, set via `TZ` in `.env`.
- No automated test suite (kept intentionally simple); verify manually via the
  pages above or curl against `/api/*`.

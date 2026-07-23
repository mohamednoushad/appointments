-- Generic resource-booking schema. Nothing here is warehouse-specific:
-- "resource" is a dock today, could be a barber chair tomorrow.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  full_name      TEXT,
  company_name   TEXT,
  role           TEXT NOT NULL DEFAULT 'grower' CHECK (role IN ('grower','admin')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS resources (
  id                     SERIAL PRIMARY KEY,
  name                   TEXT NOT NULL UNIQUE,
  resource_type          TEXT NOT NULL DEFAULT 'generic',
  slot_duration_minutes  INTEGER NOT NULL DEFAULT 30 CHECK (slot_duration_minutes > 0),
  is_active              BOOLEAN NOT NULL DEFAULT true,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS availability_rules (
  id           SERIAL PRIMARY KEY,
  resource_id  INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  day_of_week  SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday
  start_time   TIME NOT NULL,
  end_time     TIME NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_availability_rules_resource_day
  ON availability_rules(resource_id, day_of_week);

CREATE TABLE IF NOT EXISTS availability_exceptions (
  id              SERIAL PRIMARY KEY,
  resource_id     INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  exception_date  DATE NOT NULL,
  exception_type  TEXT NOT NULL DEFAULT 'closed' CHECK (exception_type IN ('closed','custom_hours')),
  start_time      TIME NULL,
  end_time        TIME NULL,
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (start_time IS NULL AND end_time IS NULL) OR
    (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
  )
);
CREATE INDEX IF NOT EXISTS idx_availability_exceptions_resource_date
  ON availability_exceptions(resource_id, exception_date);

CREATE TABLE IF NOT EXISTS appointments (
  id           SERIAL PRIMARY KEY,
  resource_id  INTEGER NOT NULL REFERENCES resources(id),
  user_id      INTEGER NOT NULL REFERENCES users(id),
  start_time   TIMESTAMPTZ NOT NULL,
  end_time     TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'booked'
               CHECK (status IN ('booked','checked_in','completed','cancelled','no_show')),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  during       TSTZRANGE GENERATED ALWAYS AS (tstzrange(start_time, end_time, '[)')) STORED,
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_appointments_resource_time ON appointments(resource_id, start_time);
CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id);

-- DB-level double-booking guard: only 'cancelled' frees a slot.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'no_overlapping_active_appointments'
  ) THEN
    ALTER TABLE appointments
      ADD CONSTRAINT no_overlapping_active_appointments
      EXCLUDE USING gist (resource_id WITH =, during WITH &&)
      WHERE (status <> 'cancelled');
  END IF;
END $$;

-- connect-pg-simple's expected session table.
CREATE TABLE IF NOT EXISTS "session" (
  "sid"    VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
  "sess"   JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");

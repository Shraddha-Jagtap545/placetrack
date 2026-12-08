-- PlaceTrack database schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student', 'coordinator')),
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id   UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cgpa      NUMERIC(4, 2) NOT NULL CHECK (cgpa BETWEEN 0 AND 10),
  branch    TEXT NOT NULL,
  grad_year INT NOT NULL CHECK (grad_year BETWEEN 2000 AND 2100)
);

CREATE TABLE IF NOT EXISTS companies (
  id      UUID PRIMARY KEY,
  name    TEXT NOT NULL,
  website TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS companies_name_unique ON companies (lower(name));

CREATE TABLE IF NOT EXISTS drives (
  id               UUID PRIMARY KEY,
  company_id       UUID NOT NULL REFERENCES companies(id),
  title            TEXT NOT NULL,
  package_lpa      NUMERIC(7, 2) NOT NULL CHECK (package_lpa > 0),
  min_cgpa         NUMERIC(4, 2) NOT NULL DEFAULT 0 CHECK (min_cgpa BETWEEN 0 AND 10),
  allowed_branches TEXT[] NOT NULL DEFAULT '{}',
  deadline         TIMESTAMPTZ NOT NULL,
  created_by       UUID NOT NULL REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS drives_deadline_idx ON drives (deadline);
CREATE INDEX IF NOT EXISTS drives_company_idx ON drives (company_id);

CREATE TABLE IF NOT EXISTS applications (
  id         UUID PRIMARY KEY,
  drive_id   UUID NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id),
  status     TEXT NOT NULL CHECK (status IN ('applied', 'shortlisted', 'interviewed', 'selected', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (drive_id, student_id)           -- a student can apply to a drive only once
);
CREATE INDEX IF NOT EXISTS applications_student_idx ON applications (student_id);

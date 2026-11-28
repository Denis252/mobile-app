-- Run this file once against the PostgreSQL database used by the API.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  age SMALLINT,
  height_cm NUMERIC(5, 1),
  weight_kg NUMERIC(5, 1),
  goal VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_age_range CHECK (age IS NULL OR (age >= 1 AND age <= 120)),
  CONSTRAINT users_height_range CHECK (height_cm IS NULL OR (height_cm > 0 AND height_cm <= 300)),
  CONSTRAINT users_weight_range CHECK (weight_kg IS NULL OR (weight_kg > 0 AND weight_kg <= 500))
);

CREATE INDEX IF NOT EXISTS users_email_idx ON users (email);

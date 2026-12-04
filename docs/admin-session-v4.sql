-- Additive PostgreSQL upgrade for the existing Next.js/Drizzle application.
-- Preferred application: npx drizzle-kit push
-- This file is an equivalent SQL alternative, NOT a Supabase Auth migration.
-- No admin credentials, drivers, bookings or reviews are modified.
BEGIN;
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash varchar(64) PRIMARY KEY,
  admin_id integer NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  credential_fingerprint varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_sessions_admin_idx ON public.admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON public.admin_sessions(expires_at);
COMMIT;

-- Only hashed session tokens are stored; there is no session signing secret.
-- The server creates a unique 256-bit random token after password verification.
-- Expiry is calculated and checked using PostgreSQL time (7 days).
-- Logout revokes the presented session rows, not all sessions for the admin.
-- A changed password_hash invalidates old sessions through the credential fingerprint.
-- Old JWT sessions intentionally require one fresh sign-in after this upgrade.

-- One-time setup codes: when an admin adds a teammate they get a code to pass on privately.
-- Only a hash is stored, so the code can't be read back from the table.
alter table public.team_members
  add column setup_code_hash text,
  add column setup_code_expires_at timestamptz;

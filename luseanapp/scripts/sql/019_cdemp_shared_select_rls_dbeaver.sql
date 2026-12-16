-- DBeaver: apply on LUSEAN Postgres before live softseek across public.cdemp works.
-- Same as migrations/019_cdemp_shared_select_rls.sql — safe to re-run.

ALTER TABLE public.cdemp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdemp FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cdemp_portal_schema ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_select ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_insert ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_update ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_delete ON public.cdemp;

CREATE POLICY cdemp_portal_select ON public.cdemp
  FOR SELECT
  USING (
    current_setting('app.portal_schema', true) IN ('sfragaadv', 'lusefin', 'casarotaria')
    AND (
      owner_schema = current_setting('app.portal_schema', true)
      OR is_deleted = 'f'
    )
  );

CREATE POLICY cdemp_portal_insert ON public.cdemp
  FOR INSERT
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

CREATE POLICY cdemp_portal_update ON public.cdemp
  FOR UPDATE
  USING (owner_schema = current_setting('app.portal_schema', true))
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

CREATE POLICY cdemp_portal_delete ON public.cdemp
  FOR DELETE
  USING (owner_schema = current_setting('app.portal_schema', true));

-- Bookkeeping: same version id as migrations/019_cdemp_shared_select_rls.sql so the app skips re-apply.
CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('019_cdemp_shared_select_rls.sql')
ON CONFLICT DO NOTHING;

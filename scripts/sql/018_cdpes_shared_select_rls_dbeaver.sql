-- DBeaver: apply on LUSEAN Postgres before live softseek across public.cdpes works.
-- Same as migrations/018_cdpes_shared_select_rls.sql — safe to re-run.

ALTER TABLE public.cdpes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdpes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cdpes_portal_schema ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_select ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_insert ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_update ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_delete ON public.cdpes;

CREATE POLICY cdpes_portal_select ON public.cdpes
  FOR SELECT
  USING (
    current_setting('app.portal_schema', true) IN ('sfragaadv', 'lusefin', 'casarotaria')
    AND (
      owner_schema = current_setting('app.portal_schema', true)
      OR is_deleted = 'f'
    )
  );

CREATE POLICY cdpes_portal_insert ON public.cdpes
  FOR INSERT
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

CREATE POLICY cdpes_portal_update ON public.cdpes
  FOR UPDATE
  USING (owner_schema = current_setting('app.portal_schema', true))
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

CREATE POLICY cdpes_portal_delete ON public.cdpes
  FOR DELETE
  USING (owner_schema = current_setting('app.portal_schema', true));

-- Bookkeeping: same version id as migrations/018_cdpes_shared_select_rls.sql so the app skips re-apply.
CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('018_cdpes_shared_select_rls.sql')
ON CONFLICT DO NOTHING;

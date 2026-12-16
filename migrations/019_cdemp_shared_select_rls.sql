-- Shared cadastro softseek for Empresas / Infobanc (mirror of 018 for cdpes):
-- portal sessions may SELECT non-deleted public.cdemp across owner_schema,
-- while INSERT/UPDATE/DELETE stay tenant-scoped (no steal / no wipe of foreign rows).
-- Idempotent.

ALTER TABLE public.cdemp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdemp FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cdemp_portal_schema ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_select ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_insert ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_update ON public.cdemp;
DROP POLICY IF EXISTS cdemp_portal_delete ON public.cdemp;

-- Read path for softseek / select: own rows (incl. soft-deleted) OR any active shared row.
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

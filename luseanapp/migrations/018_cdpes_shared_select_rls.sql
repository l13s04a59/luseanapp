-- Shared cadastro softseek for Pessoas maintenance (PR #21 model):
-- portal sessions may SELECT non-deleted public.cdpes across owner_schema,
-- while INSERT/UPDATE/DELETE stay tenant-scoped (no steal / no wipe of foreign rows).
-- Idempotent. Does not change cdemp policies.

ALTER TABLE public.cdpes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdpes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cdpes_portal_schema ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_select ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_insert ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_update ON public.cdpes;
DROP POLICY IF EXISTS cdpes_portal_delete ON public.cdpes;

-- Read path for softseek / select: own rows (incl. soft-deleted) OR any active shared row.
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

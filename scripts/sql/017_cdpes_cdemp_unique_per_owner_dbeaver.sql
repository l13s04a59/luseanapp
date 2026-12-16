-- Unique CPF/CNPJ per owner_schema — DBeaver manual equivalent of
-- migrations/017_cdpes_cdemp_unique_per_owner.sql.
-- Run once (or before the Luiz repair script). Idempotent.
-- Soft-delete / RLS / owner_schema checks unchanged.

BEGIN;

DROP INDEX IF EXISTS public.cdpes_cpf_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdpes_cpf_active_uidx
  ON public.cdpes (cpf, owner_schema)
  WHERE cpf IS NOT NULL AND is_deleted = 'f';

DROP INDEX IF EXISTS public.cdemp_cnpj_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdemp_cnpj_active_uidx
  ON public.cdemp (cnpj, owner_schema)
  WHERE is_deleted = 'f';

COMMIT;

-- Bookkeeping: same version id as migrations/017_cdpes_cdemp_unique_per_owner.sql so the app skips re-apply.
CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('017_cdpes_cdemp_unique_per_owner.sql')
ON CONFLICT DO NOTHING;

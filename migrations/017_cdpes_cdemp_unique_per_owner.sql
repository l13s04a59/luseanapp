-- Scope unique CPF/CNPJ to (document, owner_schema) so each tenant can keep
-- its own public.cdpes / public.cdemp row for the same natural key.
-- Global uniqueness blocked casarotaria from filling a stub when lusefin already
-- owned that CPF (and the same pattern for CNPJ on cdemp).
-- Idempotent. Soft-delete / RLS / owner_schema checks unchanged.

DROP INDEX IF EXISTS public.cdpes_cpf_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdpes_cpf_active_uidx
  ON public.cdpes (cpf, owner_schema)
  WHERE cpf IS NOT NULL AND is_deleted = 'f';

DROP INDEX IF EXISTS public.cdemp_cnpj_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdemp_cnpj_active_uidx
  ON public.cdemp (cnpj, owner_schema)
  WHERE is_deleted = 'f';

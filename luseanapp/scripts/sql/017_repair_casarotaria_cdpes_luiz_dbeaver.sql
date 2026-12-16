-- Repair casarotaria stub public.cdpes id=11 (LUIZ SERGIO ANDRES) from lusefin id=1.
-- Safe / idempotent for Luiz. Soft-deletes nothing on lusefin; keeps vínculo on 11.
--
-- Prerequisite: unique CPF must be per (cpf, owner_schema). This script applies
-- that index change first (same as 017_cdpes_cdemp_unique_per_owner_dbeaver.sql).
--
-- Fact:
--   id=1  lusefin      CPF 24104183091  (full fields)
--   id=11 casarotaria  empty CPF/dates/address, nome only
--   casarotaria.pessoa.cdpes_id = 11

BEGIN;

-- 1) Allow same CPF under different owner_schema
DROP INDEX IF EXISTS public.cdpes_cpf_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdpes_cpf_active_uidx
  ON public.cdpes (cpf, owner_schema)
  WHERE cpf IS NOT NULL AND is_deleted = 'f';

DROP INDEX IF EXISTS public.cdemp_cnpj_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS cdemp_cnpj_active_uidx
  ON public.cdemp (cnpj, owner_schema)
  WHERE is_deleted = 'f';

-- 2) Fill casarotaria-owned stub from lusefin row (or known CPF), keep owner_schema
UPDATE public.cdpes AS dest
SET
  cpf      = COALESCE(NULLIF(BTRIM(dest.cpf), ''), src.cpf, '24104183091'),
  nome     = COALESCE(NULLIF(BTRIM(dest.nome), ''), src.nome),
  dtnasc   = COALESCE(dest.dtnasc, src.dtnasc),
  pai      = COALESCE(NULLIF(BTRIM(dest.pai), ''), src.pai),
  mae      = COALESCE(NULLIF(BTRIM(dest.mae), ''), src.mae),
  endlogr  = COALESCE(NULLIF(BTRIM(dest.endlogr), ''), src.endlogr),
  endnum   = COALESCE(NULLIF(BTRIM(dest.endnum), ''), src.endnum),
  endcompl = COALESCE(NULLIF(BTRIM(dest.endcompl), ''), src.endcompl),
  endbai   = COALESCE(NULLIF(BTRIM(dest.endbai), ''), src.endbai),
  endcid   = COALESCE(NULLIF(BTRIM(dest.endcid), ''), src.endcid),
  enduf    = COALESCE(NULLIF(BTRIM(dest.enduf), ''), src.enduf),
  cep      = COALESCE(NULLIF(BTRIM(dest.cep), ''), src.cep),
  email    = COALESCE(NULLIF(BTRIM(dest.email), ''), src.email),
  celular  = COALESCE(NULLIF(BTRIM(dest.celular), ''), src.celular),
  fone2    = COALESCE(NULLIF(BTRIM(dest.fone2), ''), src.fone2),
  redsoc   = COALESCE(dest.redsoc, src.redsoc),
  sexo     = COALESCE(NULLIF(BTRIM(dest.sexo), ''), src.sexo),
  escolar  = COALESCE(dest.escolar, src.escolar),
  estciv   = COALESCE(dest.estciv, src.estciv),
  ocupacao = COALESCE(NULLIF(BTRIM(dest.ocupacao), ''), src.ocupacao)
FROM public.cdpes AS src
WHERE dest.id = 11
  AND dest.owner_schema = 'casarotaria'
  AND dest.is_deleted = 'f'
  AND src.id = 1
  AND src.owner_schema = 'lusefin'
  AND src.is_deleted = 'f'
  -- Skip rewrite if stub already has the expected CPF (idempotent re-run)
  AND (
    dest.cpf IS NULL
    OR BTRIM(dest.cpf) = ''
    OR dest.cpf = '24104183091'
  );

-- Fallback when id=1 is missing: still set known CPF/nome on id=11 only
UPDATE public.cdpes
SET
  cpf  = COALESCE(NULLIF(BTRIM(cpf), ''), '24104183091'),
  nome = COALESCE(NULLIF(BTRIM(nome), ''), 'LUIZ SERGIO ANDRES')
WHERE id = 11
  AND owner_schema = 'casarotaria'
  AND is_deleted = 'f'
  AND (cpf IS NULL OR BTRIM(cpf) = '');

-- 3) Confirm vínculo stays on 11 (do not re-point to lusefin id=1)
--    Soft-delete only if a mistaken link to id=1 exists under casarotaria.
UPDATE casarotaria.pessoa
SET is_deleted = 't'
WHERE cdpes_id = 1
  AND is_deleted = 'f';

INSERT INTO casarotaria.pessoa (cdpes_id, created_by, is_deleted)
SELECT 11, 'ROTARY', 'f'
WHERE NOT EXISTS (
  SELECT 1 FROM casarotaria.pessoa WHERE cdpes_id = 11
);

UPDATE casarotaria.pessoa
SET is_deleted = 'f'
WHERE cdpes_id = 11
  AND is_deleted = 't';

-- 4) Leave lusefin id=1 alone (no soft-delete of public.cdpes)

COMMIT;

-- Spot-check (run after commit):
-- SELECT id, cpf, nome, dtnasc, endcid, celular, owner_schema
-- FROM public.cdpes WHERE id IN (1, 11);
-- SELECT * FROM casarotaria.pessoa WHERE cdpes_id IN (1, 11);

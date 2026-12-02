-- Ampliação de colunas varchar em public.cdpes / public.cdemp (e *_aud) — script manual para DBeaver
-- (equivalente a migrations/012_widen_cadastro_columns.sql).
-- Rode uma vez caso a migration automática não tenha sido aplicada. É idempotente.
-- Preserva 100% dos dados existentes e NÃO toca em public.tbestciv, public.tbescol nem public.app_user.
BEGIN;

-- ---------------------------------------------------------------------------
-- public.cdpes + public.cdpes_aud
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdpes
  ALTER COLUMN nome     TYPE varchar(150),
  ALTER COLUMN pai      TYPE varchar(150),
  ALTER COLUMN mae      TYPE varchar(150),
  ALTER COLUMN endlogr  TYPE varchar(150),
  ALTER COLUMN endnum   TYPE varchar(20),
  ALTER COLUMN endcompl TYPE varchar(100),
  ALTER COLUMN endbai   TYPE varchar(100),
  ALTER COLUMN endcid   TYPE varchar(100),
  ALTER COLUMN email    TYPE varchar(150),
  ALTER COLUMN celular  TYPE varchar(30),
  ALTER COLUMN fone2    TYPE varchar(30),
  ALTER COLUMN ocupacao TYPE varchar(120);

ALTER TABLE public.cdpes_aud
  ALTER COLUMN nome     TYPE varchar(150),
  ALTER COLUMN pai      TYPE varchar(150),
  ALTER COLUMN mae      TYPE varchar(150),
  ALTER COLUMN endlogr  TYPE varchar(150),
  ALTER COLUMN endnum   TYPE varchar(20),
  ALTER COLUMN endcompl TYPE varchar(100),
  ALTER COLUMN endbai   TYPE varchar(100),
  ALTER COLUMN endcid   TYPE varchar(100),
  ALTER COLUMN email    TYPE varchar(150),
  ALTER COLUMN celular  TYPE varchar(30),
  ALTER COLUMN fone2    TYPE varchar(30),
  ALTER COLUMN ocupacao TYPE varchar(120);

-- ---------------------------------------------------------------------------
-- public.cdemp + public.cdemp_aud
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdemp
  ALTER COLUMN contato_principal TYPE varchar(150),
  ALTER COLUMN telefone          TYPE varchar(30),
  ALTER COLUMN end_complemento   TYPE varchar(100);

ALTER TABLE public.cdemp_aud
  ALTER COLUMN contato_principal TYPE varchar(150),
  ALTER COLUMN telefone          TYPE varchar(30),
  ALTER COLUMN end_complemento   TYPE varchar(100);

CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('012_widen_cadastro_columns.sql')
ON CONFLICT DO NOTHING;
COMMIT;

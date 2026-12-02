-- Widen undersized varchar columns on public.cdpes / public.cdemp (and *_aud).
-- Metadata-only ALTER COLUMN TYPE in PostgreSQL: preserves 100% of existing data,
-- idempotent on re-run, and never touches public.tbestciv, public.tbescol, or public.app_user.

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

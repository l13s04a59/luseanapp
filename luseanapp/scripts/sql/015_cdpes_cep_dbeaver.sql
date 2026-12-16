-- CEP em public.cdpes (+ auditoria) — script manual para DBeaver
-- (equivalente a migrations/015_cdpes_cep.sql).
-- Rode uma vez caso a migration automática não tenha sido aplicada. É idempotente.
-- Soft-delete / owner_schema / RLS inalterados. Não toca em tbestciv / tbescol / app_user.
BEGIN;

ALTER TABLE public.cdpes
  ADD COLUMN IF NOT EXISTS cep varchar(8);

ALTER TABLE public.cdpes_aud
  ADD COLUMN IF NOT EXISTS cep varchar(8);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cdpes_cep_digits_chk'
  ) THEN
    ALTER TABLE public.cdpes
      ADD CONSTRAINT cdpes_cep_digits_chk
      CHECK (cep IS NULL OR cep ~ '^\d{8}$');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.cdpes_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf, cep,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'I', NEW.id, NEW.cpf, NEW.nome, NEW.dtnasc, NEW.pai, NEW.mae,
      NEW.endlogr, NEW.endnum, NEW.endcompl, NEW.endbai, NEW.endcid, NEW.enduf, NEW.cep,
      NEW.email, NEW.celular, NEW.fone2, NEW.redsoc, NEW.sexo, NEW.escolar, NEW.estciv,
      NEW.ocupacao, NEW.owner_schema, NEW.is_deleted
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf, cep,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'U', NEW.id, NEW.cpf, NEW.nome, NEW.dtnasc, NEW.pai, NEW.mae,
      NEW.endlogr, NEW.endnum, NEW.endcompl, NEW.endbai, NEW.endcid, NEW.enduf, NEW.cep,
      NEW.email, NEW.celular, NEW.fone2, NEW.redsoc, NEW.sexo, NEW.escolar, NEW.estciv,
      NEW.ocupacao, NEW.owner_schema, NEW.is_deleted
    );
    RETURN NEW;
  ELSE
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf, cep,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'D', OLD.id, OLD.cpf, OLD.nome, OLD.dtnasc, OLD.pai, OLD.mae,
      OLD.endlogr, OLD.endnum, OLD.endcompl, OLD.endbai, OLD.endcid, OLD.enduf, OLD.cep,
      OLD.email, OLD.celular, OLD.fone2, OLD.redsoc, OLD.sexo, OLD.escolar, OLD.estciv,
      OLD.ocupacao, OLD.owner_schema, OLD.is_deleted
    );
    RETURN OLD;
  END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('015_cdpes_cep.sql')
ON CONFLICT DO NOTHING;
COMMIT;

-- Autorização multi-tenant em public.cdpes e public.cdemp — script manual para DBeaver
-- (equivalente a migrations/011_portal_tenant_authz.sql).
-- Rode uma vez caso a migration automática não tenha sido aplicada. É idempotente.
-- NÃO dropa nem trunca public.tbestciv ou public.tbescol.
BEGIN;
-- Multi-tenant authorization on shared public.cdpes and public.cdemp.
--  * Adds owner_schema ('sfragaadv' | 'lusefin' | 'casarotaria') to cdpes/cdemp (+ *_aud)
--  * Backfills owner_schema from existing links/cotas (with app.portal_schema set for RLS)
--  * Restricts lusefin.cotas_validate_cadastro() to owner_schema = 'lusefin'
--  * Enables FORCE ROW LEVEL SECURITY on public.cdpes and public.cdemp keyed by app.portal_schema
-- Idempotent. public.tbestciv / public.tbescol are never dropped or truncated here.

-- ---------------------------------------------------------------------------
-- public.cdpes: owner_schema + audit
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdpes
  ADD COLUMN IF NOT EXISTS owner_schema text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cdpes_owner_schema_chk'
  ) THEN
    ALTER TABLE public.cdpes
      ADD CONSTRAINT cdpes_owner_schema_chk
      CHECK (owner_schema IS NULL OR owner_schema IN ('sfragaadv', 'lusefin', 'casarotaria'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS cdpes_owner_schema_idx
  ON public.cdpes (owner_schema)
  WHERE is_deleted = 'f';

ALTER TABLE public.cdpes_aud
  ADD COLUMN IF NOT EXISTS owner_schema text;

CREATE OR REPLACE FUNCTION public.cdpes_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'I', NEW.id, NEW.cpf, NEW.nome, NEW.dtnasc, NEW.pai, NEW.mae,
      NEW.endlogr, NEW.endnum, NEW.endcompl, NEW.endbai, NEW.endcid, NEW.enduf,
      NEW.email, NEW.celular, NEW.fone2, NEW.redsoc, NEW.sexo, NEW.escolar, NEW.estciv,
      NEW.ocupacao, NEW.owner_schema, NEW.is_deleted
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'U', NEW.id, NEW.cpf, NEW.nome, NEW.dtnasc, NEW.pai, NEW.mae,
      NEW.endlogr, NEW.endnum, NEW.endcompl, NEW.endbai, NEW.endcid, NEW.enduf,
      NEW.email, NEW.celular, NEW.fone2, NEW.redsoc, NEW.sexo, NEW.escolar, NEW.estciv,
      NEW.ocupacao, NEW.owner_schema, NEW.is_deleted
    );
    RETURN NEW;
  ELSE
    INSERT INTO public.cdpes_aud (
      aud_op, id, cpf, nome, dtnasc, pai, mae,
      endlogr, endnum, endcompl, endbai, endcid, enduf,
      email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao,
      owner_schema, is_deleted
    ) VALUES (
      'D', OLD.id, OLD.cpf, OLD.nome, OLD.dtnasc, OLD.pai, OLD.mae,
      OLD.endlogr, OLD.endnum, OLD.endcompl, OLD.endbai, OLD.endcid, OLD.enduf,
      OLD.email, OLD.celular, OLD.fone2, OLD.redsoc, OLD.sexo, OLD.escolar, OLD.estciv,
      OLD.ocupacao, OLD.owner_schema, OLD.is_deleted
    );
    RETURN OLD;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- public.cdemp: owner_schema + audit
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdemp
  ADD COLUMN IF NOT EXISTS owner_schema text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cdemp_owner_schema_chk'
  ) THEN
    ALTER TABLE public.cdemp
      ADD CONSTRAINT cdemp_owner_schema_chk
      CHECK (owner_schema IS NULL OR owner_schema IN ('sfragaadv', 'lusefin', 'casarotaria'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS cdemp_owner_schema_idx
  ON public.cdemp (owner_schema)
  WHERE is_deleted = 'f';

ALTER TABLE public.cdemp_aud
  ADD COLUMN IF NOT EXISTS owner_schema text;

CREATE OR REPLACE FUNCTION public.cdemp_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.cdemp_aud (
      aud_op, id, razao_social, nome_fantasia, cnpj, segmento, contato_principal,
      telefone, email, end_logradouro, end_numero, end_complemento, end_bairro,
      end_cidade, end_uf, end_cep, site, inscricao_estadual, inscricao_municipal,
      observacoes, owner_schema, is_deleted, created_at, updated_at
    ) VALUES (
      'I', NEW.id, NEW.razao_social, NEW.nome_fantasia, NEW.cnpj, NEW.segmento,
      NEW.contato_principal, NEW.telefone, NEW.email, NEW.end_logradouro,
      NEW.end_numero, NEW.end_complemento, NEW.end_bairro, NEW.end_cidade,
      NEW.end_uf, NEW.end_cep, NEW.site, NEW.inscricao_estadual,
      NEW.inscricao_municipal, NEW.observacoes, NEW.owner_schema, NEW.is_deleted,
      NEW.created_at, NEW.updated_at
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.cdemp_aud (
      aud_op, id, razao_social, nome_fantasia, cnpj, segmento, contato_principal,
      telefone, email, end_logradouro, end_numero, end_complemento, end_bairro,
      end_cidade, end_uf, end_cep, site, inscricao_estadual, inscricao_municipal,
      observacoes, owner_schema, is_deleted, created_at, updated_at
    ) VALUES (
      'U', NEW.id, NEW.razao_social, NEW.nome_fantasia, NEW.cnpj, NEW.segmento,
      NEW.contato_principal, NEW.telefone, NEW.email, NEW.end_logradouro,
      NEW.end_numero, NEW.end_complemento, NEW.end_bairro, NEW.end_cidade,
      NEW.end_uf, NEW.end_cep, NEW.site, NEW.inscricao_estadual,
      NEW.inscricao_municipal, NEW.observacoes, NEW.owner_schema, NEW.is_deleted,
      NEW.created_at, NEW.updated_at
    );
    RETURN NEW;
  ELSE
    INSERT INTO public.cdemp_aud (
      aud_op, id, razao_social, nome_fantasia, cnpj, segmento, contato_principal,
      telefone, email, end_logradouro, end_numero, end_complemento, end_bairro,
      end_cidade, end_uf, end_cep, site, inscricao_estadual, inscricao_municipal,
      observacoes, owner_schema, is_deleted, created_at, updated_at
    ) VALUES (
      'D', OLD.id, OLD.razao_social, OLD.nome_fantasia, OLD.cnpj, OLD.segmento,
      OLD.contato_principal, OLD.telefone, OLD.email, OLD.end_logradouro,
      OLD.end_numero, OLD.end_complemento, OLD.end_bairro, OLD.end_cidade,
      OLD.end_uf, OLD.end_cep, OLD.site, OLD.inscricao_estadual,
      OLD.inscricao_municipal, OLD.observacoes, OLD.owner_schema, OLD.is_deleted,
      OLD.created_at, OLD.updated_at
    );
    RETURN OLD;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Backfill owner_schema from existing links/cotas (set app.portal_schema for RLS)
-- Temporarily disable RLS on cdpes/cdemp during backfill so re-runs stay idempotent.
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdpes NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cdpes DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdemp NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cdemp DISABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('lusefin.cotas') IS NOT NULL THEN
    PERFORM set_config('app.portal_schema', 'lusefin', true);
    UPDATE public.cdpes c
       SET owner_schema = 'lusefin'
     WHERE c.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM lusefin.cotas t
          WHERE t.tipocad = 'F' AND t.cdcad_id = c.id
       );
    UPDATE public.cdemp e
       SET owner_schema = 'lusefin'
     WHERE e.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM lusefin.cotas t
          WHERE t.tipocad = 'J' AND t.cdcad_id = e.id
       );
  END IF;

  IF to_regclass('sfragaadv.pessoa') IS NOT NULL THEN
    PERFORM set_config('app.portal_schema', 'sfragaadv', true);
    UPDATE public.cdpes c
       SET owner_schema = 'sfragaadv'
     WHERE c.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM sfragaadv.pessoa p WHERE p.cdpes_id = c.id
       );
  END IF;

  IF to_regclass('sfragaadv.empresa') IS NOT NULL THEN
    PERFORM set_config('app.portal_schema', 'sfragaadv', true);
    UPDATE public.cdemp e
       SET owner_schema = 'sfragaadv'
     WHERE e.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM sfragaadv.empresa l WHERE l.cdemp_id = e.id
       );
  END IF;

  IF to_regclass('casarotaria.pessoa') IS NOT NULL THEN
    PERFORM set_config('app.portal_schema', 'casarotaria', true);
    UPDATE public.cdpes c
       SET owner_schema = 'casarotaria'
     WHERE c.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM casarotaria.pessoa p WHERE p.cdpes_id = c.id
       );
  END IF;

  IF to_regclass('casarotaria.empresa') IS NOT NULL THEN
    PERFORM set_config('app.portal_schema', 'casarotaria', true);
    UPDATE public.cdemp e
       SET owner_schema = 'casarotaria'
     WHERE e.owner_schema IS NULL
       AND EXISTS (
         SELECT 1 FROM casarotaria.empresa l WHERE l.cdemp_id = e.id
       );
  END IF;

  PERFORM set_config('app.portal_schema', '', true);
END $$;

-- ---------------------------------------------------------------------------
-- Tighten lusefin.cotas trigger so cross-tenant cdcad_id is rejected even w/o RLS
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION lusefin.cotas_validate_cadastro()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.tipocad = 'F' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.cdpes
       WHERE id = NEW.cdcad_id AND owner_schema = 'lusefin'
    ) THEN
      RAISE EXCEPTION 'lusefin.cotas: cdcad_id % não autorizado em public.cdpes (tipocad F)', NEW.cdcad_id
        USING ERRCODE = '23503';
    END IF;
  ELSIF NEW.tipocad = 'J' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.cdemp
       WHERE id = NEW.cdcad_id AND owner_schema = 'lusefin'
    ) THEN
      RAISE EXCEPTION 'lusefin.cotas: cdcad_id % não autorizado em public.cdemp (tipocad J)', NEW.cdcad_id
        USING ERRCODE = '23503';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Defense-in-depth FORCE RLS on public.cdpes and public.cdemp
-- ---------------------------------------------------------------------------
ALTER TABLE public.cdpes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdpes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cdpes_portal_schema ON public.cdpes;
CREATE POLICY cdpes_portal_schema ON public.cdpes
  FOR ALL
  USING (owner_schema = current_setting('app.portal_schema', true))
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

ALTER TABLE public.cdemp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cdemp FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cdemp_portal_schema ON public.cdemp;
CREATE POLICY cdemp_portal_schema ON public.cdemp
  FOR ALL
  USING (owner_schema = current_setting('app.portal_schema', true))
  WITH CHECK (owner_schema = current_setting('app.portal_schema', true));

CREATE SCHEMA IF NOT EXISTS sfragaadv;
CREATE TABLE IF NOT EXISTS sfragaadv.schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sfragaadv.schema_migrations (name)
VALUES ('011_portal_tenant_authz.sql')
ON CONFLICT DO NOTHING;
COMMIT;

import { sql } from "./db";
import { PORTAL_SCHEMA_IDS, type PortalSchemaId } from "./portal-schemas";
import { digitsOnly, trunc } from "./text";

export type CdempInput = {
  razao_social?: string | null;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  segmento?: string | null;
  contato_principal?: string | null;
  telefone?: string | null;
  email?: string | null;
  end_logradouro?: string | null;
  end_numero?: string | null;
  end_complemento?: string | null;
  end_bairro?: string | null;
  end_cidade?: string | null;
  end_uf?: string | null;
  end_cep?: string | null;
  site?: string | null;
  inscricao_estadual?: string | null;
  inscricao_municipal?: string | null;
  observacoes?: string | null;
};

export type LinkedEmpresa = {
  cdemp_id: number;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  segmento: string | null;
  contato_principal: string | null;
  telefone: string | null;
  email: string | null;
  end_logradouro: string | null;
  end_numero: string | null;
  end_complemento: string | null;
  end_bairro: string | null;
  end_cidade: string | null;
  end_uf: string | null;
  end_cep: string | null;
  site: string | null;
  inscricao_estadual: string | null;
  inscricao_municipal: string | null;
  observacoes: string | null;
};

const CDEMP_SELECT = `
  e.id as cdemp_id, e.razao_social, e.nome_fantasia, e.cnpj, e.segmento,
  e.contato_principal, e.telefone, e.email,
  e.end_logradouro, e.end_numero, e.end_complemento, e.end_bairro,
  e.end_cidade, e.end_uf, e.end_cep, e.site,
  e.inscricao_estadual, e.inscricao_municipal, e.observacoes
`;

function assertSchema(schema: string): asserts schema is PortalSchemaId {
  if (!(PORTAL_SCHEMA_IDS as readonly string[]).includes(schema)) {
    throw new Error(`schema inválido: ${schema}`);
  }
}

async function ensureEmpresaLink(
  schema: PortalSchemaId,
  cdempId: number,
  createdBy: string | null,
): Promise<boolean> {
  const linkTable = `${schema}.empresa`;
  const existingLink = await sql<{ cdemp_id: number; is_deleted: string }>(
    `select cdemp_id, is_deleted from ${linkTable} where cdemp_id = $1`,
    [cdempId],
  );

  if (!existingLink[0]) {
    await sql(
      `insert into ${linkTable} (cdemp_id, created_by, is_deleted)
       values ($1, $2, 'f')`,
      [cdempId, createdBy],
    );
    return true;
  }
  if (existingLink[0].is_deleted === "t") {
    await sql(
      `update ${linkTable}
       set is_deleted = 'f', created_by = coalesce($2, created_by)
       where cdemp_id = $1`,
      [cdempId, createdBy],
    );
    return true;
  }
  return false;
}

/**
 * Upsert public.cdemp by CNPJ; then ensure active link in `{schema}.empresa`.
 */
export async function upsertCdempAndLink(
  schema: string,
  input: CdempInput,
  createdBy?: string | null,
): Promise<{ cdempId: number; linked: boolean }> {
  assertSchema(schema);

  const cnpjRaw = digitsOnly(input.cnpj);
  const cnpj = cnpjRaw && cnpjRaw.length === 14 ? cnpjRaw : null;
  if (!cnpj) {
    throw new Error("CNPJ inválido — informe 14 dígitos.");
  }

  const razao = trunc(input.razao_social, 200);
  if (!razao) {
    throw new Error("Razão social é obrigatória.");
  }

  const nomeFantasia = trunc(input.nome_fantasia, 200);
  const segmento = trunc(input.segmento, 120);
  const contato = trunc(input.contato_principal, 120);
  const telefone = trunc(input.telefone, 20);
  const email = trunc(input.email, 200);
  const endLogradouro = trunc(input.end_logradouro, 200);
  const endNumero = trunc(input.end_numero, 20);
  const endComplemento = trunc(input.end_complemento, 80);
  const endBairro = trunc(input.end_bairro, 120);
  const endCidade = trunc(input.end_cidade, 120);
  const endUf = trunc(input.end_uf, 2);
  const cepRaw = digitsOnly(input.end_cep);
  const endCep = cepRaw && cepRaw.length === 8 ? cepRaw : null;
  const site = trunc(input.site, 300);
  const ie = trunc(input.inscricao_estadual, 30);
  const im = trunc(input.inscricao_municipal, 30);
  const observacoes = trunc(input.observacoes, 4000);
  const by = trunc(createdBy, 80);

  let cdempId: number | undefined;

  const existing = await sql<{ id: number }>(
    `select id from public.cdemp
     where cnpj = $1 and is_deleted = 'f'
     limit 1`,
    [cnpj],
  );

  if (existing[0]?.id) {
    cdempId = existing[0].id;
    await sql(
      `update public.cdemp set
         razao_social = $2,
         nome_fantasia = coalesce($3, nome_fantasia),
         segmento = coalesce($4, segmento),
         contato_principal = coalesce($5, contato_principal),
         telefone = coalesce($6, telefone),
         email = coalesce($7, email),
         end_logradouro = coalesce($8, end_logradouro),
         end_numero = coalesce($9, end_numero),
         end_complemento = coalesce($10, end_complemento),
         end_bairro = coalesce($11, end_bairro),
         end_cidade = coalesce($12, end_cidade),
         end_uf = coalesce($13, end_uf),
         end_cep = coalesce($14, end_cep),
         site = coalesce($15, site),
         inscricao_estadual = coalesce($16, inscricao_estadual),
         inscricao_municipal = coalesce($17, inscricao_municipal),
         observacoes = coalesce($18, observacoes),
         updated_at = now()
       where id = $1`,
      [
        cdempId,
        razao,
        nomeFantasia,
        segmento,
        contato,
        telefone,
        email,
        endLogradouro,
        endNumero,
        endComplemento,
        endBairro,
        endCidade,
        endUf,
        endCep,
        site,
        ie,
        im,
        observacoes,
      ],
    );
  } else {
    const inserted = await sql<{ id: number }>(
      `insert into public.cdemp (
         razao_social, nome_fantasia, cnpj, segmento, contato_principal,
         telefone, email, end_logradouro, end_numero, end_complemento,
         end_bairro, end_cidade, end_uf, end_cep, site,
         inscricao_estadual, inscricao_municipal, observacoes
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
       )
       returning id`,
      [
        razao,
        nomeFantasia,
        cnpj,
        segmento,
        contato,
        telefone,
        email,
        endLogradouro,
        endNumero,
        endComplemento,
        endBairro,
        endCidade,
        endUf,
        endCep,
        site,
        ie,
        im,
        observacoes,
      ],
    );
    cdempId = inserted[0]?.id;
  }

  if (!cdempId) {
    throw new Error("Falha ao gravar public.cdemp");
  }

  const linked = await ensureEmpresaLink(schema, cdempId, by);
  return { cdempId, linked };
}

export async function listLinkedEmpresas(
  schema: string,
  limit = 50,
): Promise<LinkedEmpresa[]> {
  assertSchema(schema);
  const linkTable = `${schema}.empresa`;
  return sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}
     from ${linkTable} l
     join public.cdemp e on e.id = l.cdemp_id
     where l.is_deleted = 'f' and e.is_deleted = 'f'
     order by e.razao_social nulls last, e.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function getEmpresaById(
  cdempId: number,
): Promise<LinkedEmpresa | null> {
  const rows = await sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}
     from public.cdemp e
     where e.id = $1 and e.is_deleted = 'f'
     limit 1`,
    [cdempId],
  );
  return rows[0] ?? null;
}

/** Soft-delete schema vínculo only — never public.cdemp. */
export async function softDeleteEmpresaLink(
  schema: string,
  cdempId: number,
): Promise<boolean> {
  assertSchema(schema);
  const rows = await sql<{ cdemp_id: number }>(
    `update ${schema}.empresa
     set is_deleted = 't'
     where cdemp_id = $1 and is_deleted = 'f'
     returning cdemp_id`,
    [cdempId],
  );
  return Boolean(rows[0]);
}

export async function lookupEmpresaByCnpj(
  schema: string,
  cnpjRaw: string,
): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao";
  record?: LinkedEmpresa;
}> {
  assertSchema(schema);
  const cnpjDigits = digitsOnly(cnpjRaw);
  const cnpj = cnpjDigits && cnpjDigits.length === 14 ? cnpjDigits : null;
  if (!cnpj) throw new Error("CNPJ deve ter 14 dígitos.");

  const linked = await sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}
     from ${schema}.empresa l
     join public.cdemp e on e.id = l.cdemp_id
     where l.is_deleted = 'f' and e.is_deleted = 'f' and e.cnpj = $1
     limit 1`,
    [cnpj],
  );
  if (linked[0]) {
    return { found: true, modo: "alteracao", record: linked[0] };
  }
  const globalId = await sql<{ id: number }>(
    `select id from public.cdemp where cnpj = $1 and is_deleted = 'f' limit 1`,
    [cnpj],
  );
  if (globalId[0]?.id) {
    const global = await getEmpresaById(globalId[0].id);
    if (global) {
      return { found: true, modo: "alteracao", record: global };
    }
  }
  return { found: false, modo: "inclusao" };
}

export async function countLinkedEmpresas(
  schema: string,
): Promise<number | null> {
  assertSchema(schema);
  try {
    const rows = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from ${schema}.empresa l
       join public.cdemp e on e.id = l.cdemp_id
       where l.is_deleted = 'f' and e.is_deleted = 'f'`,
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return null;
  }
}

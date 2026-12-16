import { requireValidCnpj } from "./br-docs";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { PORTAL_SCHEMA_IDS, type PortalSchemaId } from "./portal-schemas";
import { digitsOnly, escapeLike, trunc } from "./text";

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
  /** public.cdemp.owner_schema — may differ from the session schema on shared softseek. */
  owner_schema?: string | null;
  /** Active `{schema}.empresa` vínculo for the caller's schema (softseek may return unlinked). */
  linked?: boolean;
};

const CDEMP_SELECT = `
  e.id as cdemp_id, e.razao_social, e.nome_fantasia, e.cnpj, e.segmento,
  e.contato_principal, e.telefone, e.email,
  e.end_logradouro, e.end_numero, e.end_complemento, e.end_bairro,
  e.end_cidade, e.end_uf, e.end_cep, e.site,
  e.inscricao_estadual, e.inscricao_municipal, e.observacoes,
  e.owner_schema as owner_schema
`;

function normalizeLinkedEmpresa(row: LinkedEmpresa): LinkedEmpresa {
  return {
    ...row,
    cdemp_id: Number(row.cdemp_id),
    owner_schema:
      row.owner_schema == null || row.owner_schema === ""
        ? null
        : String(row.owner_schema),
    linked: Boolean(row.linked),
  };
}

function packEmpresaMatches(matches: LinkedEmpresa[], truncated?: boolean) {
  if (matches.length === 0) {
    return {
      found: false as const,
      modo: "inclusao" as const,
      matches: [] as LinkedEmpresa[],
    };
  }
  if (matches.length === 1) {
    return {
      found: true as const,
      modo: "alteracao" as const,
      record: matches[0],
      matches,
    };
  }
  return {
    found: true as const,
    modo: "lista" as const,
    matches,
    ...(truncated ? { truncated: true } : {}),
  };
}

function assertSchema(schema: string): asserts schema is PortalSchemaId {
  if (!(PORTAL_SCHEMA_IDS as readonly string[]).includes(schema)) {
    throw new Error(`schema inválido: ${schema}`);
  }
}

/** Schemas that keep a `{schema}.empresa` link table (lusefin links through cotas instead). */
type LinkSchemaId = Exclude<PortalSchemaId, "lusefin">;

function assertLinkSchema(schema: string): asserts schema is LinkSchemaId {
  assertSchema(schema);
  if (schema === "lusefin") {
    throw new Error("LuseFin não usa vínculo de empresa — o vínculo é a cota.");
  }
}

async function ensureEmpresaLink(
  schema: LinkSchemaId,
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

function mapCdempInput(input: CdempInput) {
  const cnpj = requireValidCnpj(input.cnpj);
  const razao = trunc(input.razao_social, 200);
  if (!razao) {
    throw new Error("Razão social é obrigatória.");
  }
  const cepRaw = digitsOnly(input.end_cep);
  return {
    cnpj,
    razao,
    nomeFantasia: trunc(input.nome_fantasia, 200),
    segmento: trunc(input.segmento, 120),
    contato: trunc(input.contato_principal, 150),
    telefone: trunc(input.telefone, 30),
    email: trunc(input.email, 200),
    endLogradouro: trunc(input.end_logradouro, 200),
    endNumero: trunc(input.end_numero, 20),
    endComplemento: trunc(input.end_complemento, 100),
    endBairro: trunc(input.end_bairro, 120),
    endCidade: trunc(input.end_cidade, 120),
    endUf: trunc(input.end_uf, 2),
    endCep: cepRaw && cepRaw.length === 8 ? cepRaw : null,
    site: trunc(input.site, 300),
    ie: trunc(input.inscricao_estadual, 30),
    im: trunc(input.inscricao_municipal, 30),
    observacoes: trunc(input.observacoes, 4000),
  };
}

function friendlyCdempError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (
    (/cdemp_cnpj_active_uidx|cdemp_cnpj/i.test(message) && /unique|duplicate/i.test(message)) ||
    (code === "23505" && /cnpj/i.test(message))
  ) {
    throw new PortalHttpError(409, "CNPJ já cadastrado.");
  }
  throw error;
}

/**
 * Upsert public.cdemp by CNPJ scoped to caller's schema.
 * Same CNPJ under another owner_schema is ignored — a new tenant-owned row is
 * inserted with the form payload (no cross-tenant steal). Within this
 * owner_schema, CNPJ match updates that row. Unique collision in-schema → 409.
 * Never soft-deletes public.cdemp and never touches schema link tables.
 */
export async function upsertCdemp(
  schema: string,
  input: CdempInput,
): Promise<{ cdempId: number }> {
  assertSchema(schema);
  const f = mapCdempInput(input);

  const existing = await sql<{ id: number }>(
    `select id from public.cdemp
     where cnpj = $1 and owner_schema = $2 and is_deleted = 'f'
     limit 1`,
    [f.cnpj, schema],
  );

  let cdempId: number | undefined;

  if (existing[0]?.id) {
    cdempId = existing[0].id;
    await sql(
      `update public.cdemp set
         razao_social = $3,
         nome_fantasia = coalesce($4, nome_fantasia),
         segmento = coalesce($5, segmento),
         contato_principal = coalesce($6, contato_principal),
         telefone = coalesce($7, telefone),
         email = coalesce($8, email),
         end_logradouro = coalesce($9, end_logradouro),
         end_numero = coalesce($10, end_numero),
         end_complemento = coalesce($11, end_complemento),
         end_bairro = coalesce($12, end_bairro),
         end_cidade = coalesce($13, end_cidade),
         end_uf = coalesce($14, end_uf),
         end_cep = coalesce($15, end_cep),
         site = coalesce($16, site),
         inscricao_estadual = coalesce($17, inscricao_estadual),
         inscricao_municipal = coalesce($18, inscricao_municipal),
         observacoes = coalesce($19, observacoes),
         updated_at = now()
       where id = $1 and owner_schema = $2 and is_deleted = 'f'`,
      [
        cdempId,
        schema,
        f.razao,
        f.nomeFantasia,
        f.segmento,
        f.contato,
        f.telefone,
        f.email,
        f.endLogradouro,
        f.endNumero,
        f.endComplemento,
        f.endBairro,
        f.endCidade,
        f.endUf,
        f.endCep,
        f.site,
        f.ie,
        f.im,
        f.observacoes,
      ],
    );
  } else {
    try {
      const inserted = await sql<{ id: number }>(
        `insert into public.cdemp (
           razao_social, nome_fantasia, cnpj, segmento, contato_principal,
           telefone, email, end_logradouro, end_numero, end_complemento,
           end_bairro, end_cidade, end_uf, end_cep, site,
           inscricao_estadual, inscricao_municipal, observacoes, owner_schema
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19
         )
         returning id`,
        [
          f.razao,
          f.nomeFantasia,
          f.cnpj,
          f.segmento,
          f.contato,
          f.telefone,
          f.email,
          f.endLogradouro,
          f.endNumero,
          f.endComplemento,
          f.endBairro,
          f.endCidade,
          f.endUf,
          f.endCep,
          f.site,
          f.ie,
          f.im,
          f.observacoes,
          schema,
        ],
      );
      cdempId = inserted[0]?.id;
    } catch (error) {
      friendlyCdempError(error);
    }
  }

  if (!cdempId) {
    throw new Error("Falha ao gravar public.cdemp");
  }
  return { cdempId };
}

/** Update an existing active public.cdemp by id only if owned by caller's schema. */
export async function saveCdempById(
  schema: string,
  cdempId: number,
  input: CdempInput,
): Promise<LinkedEmpresa> {
  assertSchema(schema);
  const f = mapCdempInput(input);
  try {
    const rows = await sql<{ id: number }>(
      `update public.cdemp set
         razao_social = $3,
         nome_fantasia = $4,
         cnpj = $5,
         segmento = $6,
         contato_principal = $7,
         telefone = $8,
         email = $9,
         end_logradouro = $10,
         end_numero = $11,
         end_complemento = $12,
         end_bairro = $13,
         end_cidade = $14,
         end_uf = $15,
         end_cep = $16,
         site = $17,
         inscricao_estadual = $18,
         inscricao_municipal = $19,
         observacoes = $20,
         updated_at = now()
       where id = $1 and owner_schema = $2 and is_deleted = 'f'
       returning id`,
      [
        cdempId,
        schema,
        f.razao,
        f.nomeFantasia,
        f.cnpj,
        f.segmento,
        f.contato,
        f.telefone,
        f.email,
        f.endLogradouro,
        f.endNumero,
        f.endComplemento,
        f.endBairro,
        f.endCidade,
        f.endUf,
        f.endCep,
        f.site,
        f.ie,
        f.im,
        f.observacoes,
      ],
    );
    if (!rows[0]) {
      throw new PortalHttpError(
        403,
        "Empresa não encontrada ou sem permissão neste ambiente.",
      );
    }
  } catch (error) {
    friendlyCdempError(error);
  }
  const row = await getEmpresaById(schema, cdempId);
  if (!row) {
    throw new PortalHttpError(
      403,
      "Empresa não encontrada ou sem permissão neste ambiente.",
    );
  }
  return row;
}

/**
 * Update existing cdemp by id only if actively linked & owned by caller's schema.
 * When the form CNPJ already exists on another row of the same owner_schema, update
 * that row (and its vínculo) instead of colliding with a stub. Soft-deletes the
 * edited stub's vínculo when consolidating; never soft-deletes public.cdemp.
 */
export async function saveEmpresaById(
  schema: string,
  cdempId: number,
  input: CdempInput,
  createdBy?: string | null,
): Promise<LinkedEmpresa> {
  assertLinkSchema(schema);
  const linked = await sql<{ cdemp_id: number }>(
    `select cdemp_id from ${schema}.empresa
     where cdemp_id = $1 and is_deleted = 'f'
     limit 1`,
    [cdempId],
  );
  if (!linked[0]) {
    throw new PortalHttpError(
      403,
      "Empresa não vinculada ou sem permissão neste ambiente.",
    );
  }
  const by = trunc(createdBy, 80);
  const f = mapCdempInput(input);
  let targetId = cdempId;

  const byCnpj = await sql<{ id: number }>(
    `select id from public.cdemp
     where cnpj = $1 and owner_schema = $2 and is_deleted = 'f'
     limit 1`,
    [f.cnpj, schema],
  );
  const existingId = byCnpj[0]?.id;
  if (existingId && existingId !== cdempId) {
    targetId = existingId;
    await softDeleteEmpresaLink(schema, cdempId);
  }

  const row = await saveCdempById(schema, targetId, input);
  await ensureEmpresaLink(schema, targetId, by);
  return row;
}

/** Upsert public.cdemp by CNPJ (scoped to schema); then ensure active link in `{schema}.empresa` (not lusefin). */
export async function upsertCdempAndLink(
  schema: string,
  input: CdempInput,
  createdBy?: string | null,
): Promise<{ cdempId: number; linked: boolean }> {
  assertLinkSchema(schema);
  const by = trunc(createdBy, 80);
  const { cdempId } = await upsertCdemp(schema, input);
  const linked = await ensureEmpresaLink(schema, cdempId, by);
  return { cdempId, linked };
}

export async function listLinkedEmpresas(
  schema: string,
  limit = 50,
): Promise<LinkedEmpresa[]> {
  assertLinkSchema(schema);
  const linkTable = `${schema}.empresa`;
  return sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}
     from ${linkTable} l
     join public.cdemp e on e.id = l.cdemp_id
     where l.is_deleted = 'f' and e.is_deleted = 'f' and e.owner_schema = $1
     order by e.razao_social nulls last, e.id
     limit $2`,
    [schema, Math.min(Math.max(limit, 1), 200)],
  );
}

export async function getEmpresaById(
  schema: string,
  cdempId: number,
): Promise<LinkedEmpresa | null> {
  assertSchema(schema);
  const rows = await sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}
     from public.cdemp e
     where e.id = $1 and e.owner_schema = $2 and e.is_deleted = 'f'
     limit 1`,
    [cdempId, schema],
  );
  return rows[0] ?? null;
}

/** Soft-delete schema vínculo only — never public.cdemp. */
export async function softDeleteEmpresaLink(
  schema: string,
  cdempId: number,
): Promise<boolean> {
  assertLinkSchema(schema);
  const rows = await sql<{ cdemp_id: number }>(
    `update ${schema}.empresa
     set is_deleted = 't'
     where cdemp_id = $1 and is_deleted = 'f'
     returning cdemp_id`,
    [cdempId],
  );
  return Boolean(rows[0]);
}

/**
 * Company lookup: CNPJ exact (digits-normalized) or softseek on razão social / nome fantasia.
 * - lusefin: tenant-owned public.cdemp only (owner_schema='lusefin').
 * - sfragaadv/casarotaria:
 *   - default: shared softseek on non-deleted public.cdemp (any owner_schema);
 *     left-joins `{schema}.empresa` for linked flag.
 *   - linkedOnly: INNER JOIN `{schema}.empresa` — only companies already cadastradas
 *     em Empresas (any owner_schema). Use for domain pickers that require vínculo.
 */
export async function lookupEmpresa(
  schema: string,
  input: {
    by: "cnpj" | "nome_fantasia" | "nome";
    q: string;
    /** When true (link schemas only): restrict to active `{schema}.empresa` rows. */
    linkedOnly?: boolean;
  },
): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  record?: LinkedEmpresa;
  matches: LinkedEmpresa[];
  truncated?: boolean;
}> {
  assertSchema(schema);
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe CNPJ ou nome fantasia para buscar.");

  // LuseFin entidades: stay on own owner_schema.
  if (schema === "lusefin") {
    if (input.by === "cnpj") {
      const cnpj = requireValidCnpj(q);
      const rows = await sql<LinkedEmpresa>(
        `select ${CDEMP_SELECT}, true as linked
         from public.cdemp e
         where e.is_deleted = 'f' and e.owner_schema = $1 and e.cnpj = $2
         limit 1`,
        [schema, cnpj],
      );
      return packEmpresaMatches(rows.map(normalizeLinkedEmpresa));
    }

    const pattern = `%${escapeLike(q)}%`;
    const limit = 40;
    const rows = await sql<LinkedEmpresa>(
      `select ${CDEMP_SELECT}, true as linked
       from public.cdemp e
       where e.is_deleted = 'f'
         and e.owner_schema = $1
         and (e.razao_social ilike $2 escape '\\'
              or e.nome_fantasia ilike $2 escape '\\')
       order by coalesce(e.nome_fantasia, e.razao_social), e.razao_social, e.id
       limit $3`,
      [schema, pattern, limit + 1],
    );
    const truncated = rows.length > limit;
    return packEmpresaMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedEmpresa),
      truncated,
    );
  }

  assertLinkSchema(schema);
  const linkTable = `${schema}.empresa`;

  if (input.linkedOnly) {
    const linkedFrom = `from ${linkTable} l
      join public.cdemp e on e.id = l.cdemp_id`;
    const linkedWhere = `l.is_deleted = 'f' and e.is_deleted = 'f'`;
    const linkedOrder = `order by coalesce(e.nome_fantasia, e.razao_social), e.razao_social, e.id`;

    if (input.by === "cnpj") {
      const cnpj = requireValidCnpj(q);
      const limit = 40;
      const rows = await sql<LinkedEmpresa>(
        `select ${CDEMP_SELECT}, true as linked
         ${linkedFrom}
         where ${linkedWhere} and e.cnpj = $1
         ${linkedOrder}
         limit $2`,
        [cnpj, limit + 1],
      );
      const truncated = rows.length > limit;
      return packEmpresaMatches(
        (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedEmpresa),
        truncated,
      );
    }

    const pattern = `%${escapeLike(q)}%`;
    const limit = 40;
    const rows = await sql<LinkedEmpresa>(
      `select ${CDEMP_SELECT}, true as linked
       ${linkedFrom}
       where ${linkedWhere}
         and (e.razao_social ilike $1 escape '\\'
              or e.nome_fantasia ilike $1 escape '\\')
       ${linkedOrder}
       limit $2`,
      [pattern, limit + 1],
    );
    const truncated = rows.length > limit;
    return packEmpresaMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedEmpresa),
      truncated,
    );
  }

  const sharedFrom = `from public.cdemp e
    left join ${linkTable} l on l.cdemp_id = e.id and l.is_deleted = 'f'`;
  const linkedExpr = `(l.cdemp_id is not null) as linked`;
  const preferOwn = `order by (e.owner_schema = $1) desc, (l.cdemp_id is not null) desc,
    coalesce(e.nome_fantasia, e.razao_social), e.razao_social, e.id`;

  if (input.by === "cnpj") {
    const cnpj = requireValidCnpj(q);
    const limit = 40;
    const rows = await sql<LinkedEmpresa>(
      `select ${CDEMP_SELECT}, ${linkedExpr}
       ${sharedFrom}
       where e.is_deleted = 'f' and e.cnpj = $2
       ${preferOwn}
       limit $3`,
      [schema, cnpj, limit + 1],
    );
    const truncated = rows.length > limit;
    return packEmpresaMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedEmpresa),
      truncated,
    );
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<LinkedEmpresa>(
    `select ${CDEMP_SELECT}, ${linkedExpr}
     ${sharedFrom}
     where e.is_deleted = 'f'
       and (e.razao_social ilike $2 escape '\\'
            or e.nome_fantasia ilike $2 escape '\\')
     ${preferOwn}
     limit $3`,
    [schema, pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  return packEmpresaMatches(
    (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedEmpresa),
    truncated,
  );
}

/** @deprecated Prefer lookupEmpresa({ by: 'cnpj', q }) — kept for call sites. */
export async function lookupEmpresaByCnpj(
  schema: string,
  cnpjRaw: string,
  linkedOnly?: boolean,
): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  record?: LinkedEmpresa;
  matches?: LinkedEmpresa[];
  truncated?: boolean;
}> {
  return lookupEmpresa(schema, {
    by: "cnpj",
    q: cnpjRaw,
    linkedOnly,
  });
}

export async function countLinkedEmpresas(
  schema: string,
): Promise<number | null> {
  assertLinkSchema(schema);
  try {
    const rows = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from ${schema}.empresa l
       join public.cdemp e on e.id = l.cdemp_id
       where l.is_deleted = 'f' and e.is_deleted = 'f' and e.owner_schema = $1`,
      [schema],
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return null;
  }
}

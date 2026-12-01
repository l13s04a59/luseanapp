import { sql } from "./db";
import { PORTAL_SCHEMA_IDS, type PortalSchemaId } from "./portal-schemas";
import { digitsOnly, escapeLike, trunc } from "./text";

export type CdpesInput = {
  cpf?: string | null;
  nome?: string | null;
  celular?: string | null;
  email?: string | null;
};

export type LinkedPessoa = {
  cdpes_id: number;
  cpf: string | null;
  nome: string | null;
  celular: string | null;
  email: string | null;
};

function assertSchema(schema: string): asserts schema is PortalSchemaId {
  if (!(PORTAL_SCHEMA_IDS as readonly string[]).includes(schema)) {
    throw new Error(`schema inválido: ${schema}`);
  }
}

async function ensurePessoaLink(
  schema: PortalSchemaId,
  cdpesId: number,
  createdBy: string | null,
): Promise<boolean> {
  const linkTable = `${schema}.pessoa`;
  const existingLink = await sql<{ cdpes_id: number; is_deleted: string }>(
    `select cdpes_id, is_deleted from ${linkTable} where cdpes_id = $1`,
    [cdpesId],
  );

  if (!existingLink[0]) {
    await sql(
      `insert into ${linkTable} (cdpes_id, created_by, is_deleted)
       values ($1, $2, 'f')`,
      [cdpesId, createdBy],
    );
    return true;
  }
  if (existingLink[0].is_deleted === "t") {
    await sql(
      `update ${linkTable}
       set is_deleted = 'f', created_by = coalesce($2, created_by)
       where cdpes_id = $1`,
      [cdpesId, createdBy],
    );
    return true;
  }
  return false;
}

/**
 * Upsert public.cdpes by CPF when present; otherwise insert a new row.
 * Then ensure an active link row in `{schema}.pessoa`.
 */
export async function upsertCdpesAndLink(
  schema: string,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<{ cdpesId: number; linked: boolean }> {
  assertSchema(schema);

  const cpfRaw = digitsOnly(input.cpf);
  const cpf = cpfRaw && cpfRaw.length === 11 ? cpfRaw : null;
  const nome = trunc(input.nome, 40);
  if (!nome && !cpf) {
    throw new Error("Informe ao menos nome ou CPF.");
  }
  const celular = trunc(input.celular, 20);
  const email = trunc(input.email, 40);
  const by = trunc(createdBy, 80);

  let cdpesId: number | undefined;

  if (cpf) {
    const existing = await sql<{ id: number }>(
      `select id from public.cdpes
       where cpf = $1 and is_deleted = 'f'
       limit 1`,
      [cpf],
    );
    if (existing[0]?.id) {
      cdpesId = existing[0].id;
      await sql(
        `update public.cdpes set
           nome = coalesce($2, nome),
           celular = coalesce($3, celular),
           email = coalesce($4, email)
         where id = $1`,
        [cdpesId, nome, celular, email],
      );
    }
  }

  if (cdpesId === undefined) {
    const inserted = await sql<{ id: number }>(
      `insert into public.cdpes (cpf, nome, celular, email)
       values ($1, $2, $3, $4)
       returning id`,
      [cpf, nome, celular, email],
    );
    cdpesId = inserted[0]?.id;
  }

  if (!cdpesId) {
    throw new Error("Falha ao gravar public.cdpes");
  }

  const linked = await ensurePessoaLink(schema, cdpesId, by);
  return { cdpesId, linked };
}

/** People visible to a schema: active local link + active cdpes. */
export async function listLinkedPessoas(
  schema: string,
  limit = 50,
): Promise<LinkedPessoa[]> {
  assertSchema(schema);
  const linkTable = `${schema}.pessoa`;
  return sql<LinkedPessoa>(
    `select c.id as cdpes_id, c.cpf, c.nome, c.celular, c.email
     from ${linkTable} p
     join public.cdpes c on c.id = p.cdpes_id
     where p.is_deleted = 'f' and c.is_deleted = 'f'
     order by c.nome nulls last, c.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function softDeletePessoaLink(
  schema: string,
  cdpesId: number,
): Promise<boolean> {
  assertSchema(schema);
  const rows = await sql<{ cdpes_id: number }>(
    `update ${schema}.pessoa
     set is_deleted = 't'
     where cdpes_id = $1 and is_deleted = 'f'
     returning cdpes_id`,
    [cdpesId],
  );
  return Boolean(rows[0]);
}

export async function countLinkedPessoas(schema: string): Promise<number | null> {
  assertSchema(schema);
  try {
    const rows = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from ${schema}.pessoa p
       join public.cdpes c on c.id = p.cdpes_id
       where p.is_deleted = 'f' and c.is_deleted = 'f'`,
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return null;
  }
}

export type PessoaLookupMatch = LinkedPessoa;

/**
 * LuseFin person lookup: CPF exact or nome softseek among lusefin.pessoa links.
 * Multiple nome matches → list (caller picks). Zero → inclusão.
 */
export async function lookupPessoaLusefin(input: {
  by: "cpf" | "nome";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: PessoaLookupMatch[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe CPF ou nome para buscar.");

  if (input.by === "cpf") {
    const cpf = digitsOnly(q);
    if (!cpf || cpf.length !== 11) {
      throw new Error("CPF deve ter 11 dígitos.");
    }
    const rows = await sql<PessoaLookupMatch>(
      `select c.id as cdpes_id, c.cpf, c.nome, c.celular, c.email
       from public.cdpes c
       join lusefin.pessoa p on p.cdpes_id = c.id and p.is_deleted = 'f'
       where c.is_deleted = 'f' and c.cpf = $1
       limit 1`,
      [cpf],
    );
    if (rows[0]) {
      return { found: true, modo: "alteracao", matches: rows };
    }
    // Also allow match in cdpes without link yet → alteração of person + link on save
    const global = await sql<PessoaLookupMatch>(
      `select c.id as cdpes_id, c.cpf, c.nome, c.celular, c.email
       from public.cdpes c
       where c.is_deleted = 'f' and c.cpf = $1
       limit 1`,
      [cpf],
    );
    if (global[0]) {
      return { found: true, modo: "alteracao", matches: global };
    }
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<PessoaLookupMatch>(
    `select c.id as cdpes_id, c.cpf, c.nome, c.celular, c.email
     from public.cdpes c
     join lusefin.pessoa p on p.cdpes_id = c.id and p.is_deleted = 'f'
     where c.is_deleted = 'f'
       and c.nome ilike $1 escape '\\'
     order by c.nome nulls last, c.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) {
    return { found: false, modo: "inclusao", matches: [] };
  }
  if (matches.length === 1) {
    return { found: true, modo: "alteracao", matches };
  }
  return { found: true, modo: "lista", matches, truncated };
}

export async function getPessoaLusefinById(
  cdpesId: number,
): Promise<PessoaLookupMatch | null> {
  const rows = await sql<PessoaLookupMatch>(
    `select c.id as cdpes_id, c.cpf, c.nome, c.celular, c.email
     from public.cdpes c
     where c.id = $1 and c.is_deleted = 'f'
     limit 1`,
    [cdpesId],
  );
  return rows[0] ?? null;
}

/** Update existing cdpes by id + ensure lusefin.pessoa link. */
export async function savePessoaLusefinById(
  cdpesId: number,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<PessoaLookupMatch> {
  const cpfRaw = digitsOnly(input.cpf);
  const cpf = cpfRaw && cpfRaw.length === 11 ? cpfRaw : null;
  const nome = trunc(input.nome, 40);
  if (!nome && !cpf) {
    throw new Error("Informe ao menos nome ou CPF.");
  }
  const celular = trunc(input.celular, 20);
  const email = trunc(input.email, 40);
  const by = trunc(createdBy, 80);

  await sql(
    `update public.cdpes set
       cpf = coalesce($2, cpf),
       nome = coalesce($3, nome),
       celular = coalesce($4, celular),
       email = coalesce($5, email)
     where id = $1 and is_deleted = 'f'`,
    [cdpesId, cpf, nome, celular, email],
  );
  await ensurePessoaLink("lusefin", cdpesId, by);
  const row = await getPessoaLusefinById(cdpesId);
  if (!row) throw new Error("Pessoa não encontrada após gravar.");
  return row;
}

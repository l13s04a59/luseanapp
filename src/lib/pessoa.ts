import { parseFlexibleDate } from "./br-date";
import { isValidCpf, requireValidCpf } from "./br-docs";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { PORTAL_SCHEMA_IDS, type PortalSchemaId } from "./portal-schemas";
import { digitsOnly, escapeLike, trunc } from "./text";

/** Full public.cdpes payload for maintenance screens. */
export type CdpesInput = {
  cpf?: string | null;
  nome?: string | null;
  dtnasc?: string | null;
  pai?: string | null;
  mae?: string | null;
  endlogr?: string | null;
  endnum?: string | null;
  endcompl?: string | null;
  endbai?: string | null;
  endcid?: string | null;
  enduf?: string | null;
  cep?: string | null;
  email?: string | null;
  celular?: string | null;
  fone2?: string | null;
  redsoc?: string | null;
  sexo?: string | null;
  escolar?: number | string | null;
  estciv?: number | string | null;
  ocupacao?: string | null;
};

export type LinkedPessoa = {
  cdpes_id: number;
  cpf: string | null;
  nome: string | null;
  dtnasc: string | null;
  pai: string | null;
  mae: string | null;
  endlogr: string | null;
  endnum: string | null;
  endcompl: string | null;
  endbai: string | null;
  endcid: string | null;
  enduf: string | null;
  cep: string | null;
  email: string | null;
  celular: string | null;
  fone2: string | null;
  redsoc: unknown;
  sexo: string | null;
  escolar: number | null;
  estciv: number | null;
  ocupacao: string | null;
  /** public.cdpes.owner_schema — may differ from the session schema on shared softseek. */
  owner_schema?: string | null;
  /** Active `{schema}.pessoa` vínculo for the caller's schema (softseek may return unlinked). */
  linked?: boolean;
};

export type PessoaLookupMatch = LinkedPessoa;

/** Always alias public.cdpes as `c`; join link tables as `l` (never `p`) to avoid clashes. */
const CDPES_SELECT = `
  c.id as cdpes_id,
  c.cpf as cpf,
  c.nome as nome,
  c.dtnasc::text as dtnasc,
  c.pai as pai,
  c.mae as mae,
  c.endlogr as endlogr,
  c.endnum as endnum,
  c.endcompl as endcompl,
  c.endbai as endbai,
  c.endcid as endcid,
  c.enduf as enduf,
  c.cep as cep,
  c.email as email,
  c.celular as celular,
  c.fone2 as fone2,
  c.redsoc as redsoc,
  c.sexo as sexo,
  c.escolar as escolar,
  c.estciv as estciv,
  c.ocupacao as ocupacao,
  c.owner_schema as owner_schema
`;

/** Coerce pg row → LinkedPessoa (stable JSON shape for list/UI). */
export function normalizeLinkedPessoa(row: LinkedPessoa): LinkedPessoa {
  const dtnasc =
    row.dtnasc == null || row.dtnasc === ""
      ? null
      : String(row.dtnasc).slice(0, 10);
  return {
    cdpes_id: Number(row.cdpes_id),
    cpf: row.cpf == null || row.cpf === "" ? null : String(row.cpf),
    nome: row.nome == null || row.nome === "" ? null : String(row.nome),
    dtnasc,
    pai: row.pai == null || row.pai === "" ? null : String(row.pai),
    mae: row.mae == null || row.mae === "" ? null : String(row.mae),
    endlogr: row.endlogr == null || row.endlogr === "" ? null : String(row.endlogr),
    endnum: row.endnum == null || row.endnum === "" ? null : String(row.endnum),
    endcompl:
      row.endcompl == null || row.endcompl === "" ? null : String(row.endcompl),
    endbai: row.endbai == null || row.endbai === "" ? null : String(row.endbai),
    endcid: row.endcid == null || row.endcid === "" ? null : String(row.endcid),
    enduf: row.enduf == null || row.enduf === "" ? null : String(row.enduf),
    cep: row.cep == null || row.cep === "" ? null : String(row.cep),
    email: row.email == null || row.email === "" ? null : String(row.email),
    celular:
      row.celular == null || row.celular === "" ? null : String(row.celular),
    fone2: row.fone2 == null || row.fone2 === "" ? null : String(row.fone2),
    redsoc: row.redsoc ?? null,
    sexo: row.sexo == null || row.sexo === "" ? null : String(row.sexo),
    escolar:
      row.escolar == null || !Number.isFinite(Number(row.escolar))
        ? null
        : Number(row.escolar),
    estciv:
      row.estciv == null || !Number.isFinite(Number(row.estciv))
        ? null
        : Number(row.estciv),
    ocupacao:
      row.ocupacao == null || row.ocupacao === "" ? null : String(row.ocupacao),
    owner_schema:
      row.owner_schema == null || row.owner_schema === ""
        ? null
        : String(row.owner_schema),
    linked: row.linked == null ? undefined : Boolean(row.linked),
  };
}

function assertSchema(schema: string): asserts schema is PortalSchemaId {
  if (!(PORTAL_SCHEMA_IDS as readonly string[]).includes(schema)) {
    throw new Error(`schema inválido: ${schema}`);
  }
}

/** Schemas that keep a `{schema}.pessoa` link table (lusefin links through cotas instead). */
type LinkSchemaId = Exclude<PortalSchemaId, "lusefin">;

function assertLinkSchema(schema: string): asserts schema is LinkSchemaId {
  assertSchema(schema);
  if (schema === "lusefin") {
    throw new Error("LuseFin não usa vínculo de pessoa — o vínculo é a cota.");
  }
}

function normalizeSexo(value: string | null | undefined): string | null {
  if (!value) return null;
  const s = String(value).trim().toUpperCase();
  if (s === "M" || s === "F" || s === "O") return s;
  return null;
}

function normalizeEscolar(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null;
  return n;
}

function normalizeEstciv(value: number | string | null | undefined): number | null {
  return normalizeEscolar(value);
}

function normalizeDate(value: string | null | undefined): string | null {
  return parseFlexibleDate(value, "Data de nascimento");
}

function normalizeCep(value: string | null | undefined): string | null {
  const d = digitsOnly(value);
  if (!d) return null;
  if (d.length !== 8) {
    throw new Error("CEP deve ter 8 dígitos.");
  }
  return d;
}

function normalizeRedsoc(value: string | null | undefined): unknown | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    return { note: trunc(s, 500) };
  }
}

function mapInput(input: CdpesInput) {
  const cpfRaw = digitsOnly(input.cpf);
  let cpf: string | null = null;
  if (cpfRaw) {
    if (cpfRaw.length !== 11) {
      throw new Error("CPF deve ter 11 dígitos.");
    }
    if (!isValidCpf(cpfRaw)) {
      throw new Error("CPF inválido — dígito verificador não confere.");
    }
    cpf = cpfRaw;
  }
  const nome = trunc(input.nome, 150);
  if (!nome && !cpf) {
    throw new Error("Informe ao menos nome ou CPF.");
  }
  return {
    cpf,
    nome,
    dtnasc: normalizeDate(input.dtnasc ?? null),
    pai: trunc(input.pai, 150),
    mae: trunc(input.mae, 150),
    endlogr: trunc(input.endlogr, 150),
    endnum: trunc(input.endnum, 20),
    endcompl: trunc(input.endcompl, 100),
    endbai: trunc(input.endbai, 100),
    endcid: trunc(input.endcid, 100),
    enduf: trunc(input.enduf, 2),
    cep: normalizeCep(input.cep ?? null),
    email: trunc(input.email, 150),
    celular: trunc(input.celular, 30),
    fone2: trunc(input.fone2, 30),
    redsoc: normalizeRedsoc(input.redsoc ?? null),
    sexo: normalizeSexo(input.sexo ?? null),
    escolar: normalizeEscolar(input.escolar ?? null),
    estciv: normalizeEstciv(input.estciv ?? null),
    ocupacao: trunc(input.ocupacao, 120),
  };
}

async function ensurePessoaLink(
  schema: LinkSchemaId,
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

function friendlyCdpesError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  if (
    /cdpes_cpf_active_uidx/i.test(message) ||
    (code === "23505" && /cpf/i.test(message))
  ) {
    throw new PortalHttpError(409, "CPF já cadastrado.");
  }
  throw error;
}

async function updateCdpesFull(
  schema: PortalSchemaId,
  cdpesId: number,
  m: ReturnType<typeof mapInput>,
): Promise<boolean> {
  // Persist every mapped form field onto the tenant-owned row. Non-null values
  // always win; null keeps prior value (except escolar/estciv which may clear).
  // Never touches rows of another owner_schema (WHERE owner_schema = $2).
  const rows = await sql<{ id: number }>(
    `update public.cdpes set
       cpf = coalesce($3, cpf),
       nome = coalesce($4, nome),
       dtnasc = coalesce($5::date, dtnasc),
       pai = coalesce($6, pai),
       mae = coalesce($7, mae),
       endlogr = coalesce($8, endlogr),
       endnum = coalesce($9, endnum),
       endcompl = coalesce($10, endcompl),
       endbai = coalesce($11, endbai),
       endcid = coalesce($12, endcid),
       enduf = coalesce($13, enduf),
       cep = coalesce($14, cep),
       email = coalesce($15, email),
       celular = coalesce($16, celular),
       fone2 = coalesce($17, fone2),
       redsoc = coalesce($18::jsonb, redsoc),
       sexo = coalesce($19, sexo),
       escolar = $20,
       estciv = $21,
       ocupacao = coalesce($22, ocupacao)
     where id = $1 and owner_schema = $2 and is_deleted = 'f'
     returning id`,
    [
      cdpesId,
      schema,
      m.cpf,
      m.nome,
      m.dtnasc,
      m.pai,
      m.mae,
      m.endlogr,
      m.endnum,
      m.endcompl,
      m.endbai,
      m.endcid,
      m.enduf,
      m.cep,
      m.email,
      m.celular,
      m.fone2,
      m.redsoc === null ? null : JSON.stringify(m.redsoc),
      m.sexo,
      m.escolar,
      m.estciv,
      m.ocupacao,
    ],
  );
  return rows.length > 0;
}

/**
 * Upsert public.cdpes scoped to caller's schema (by CPF when present; otherwise insert).
 * Same CPF under another owner_schema is ignored — a new tenant-owned row is inserted
 * with the form payload (no cross-tenant steal). Within this owner_schema, CPF match
 * updates that row instead of creating a second stub. Unique collision in-schema → 409.
 * Never soft-deletes public.cdpes and never touches schema link tables.
 */
export async function upsertCdpes(
  schema: string,
  input: CdpesInput,
): Promise<{ cdpesId: number }> {
  assertSchema(schema);
  const m = mapInput(input);
  try {
    let cdpesId: number | undefined;

    if (m.cpf) {
      const existing = await sql<{ id: number }>(
        `select id from public.cdpes
         where cpf = $1 and owner_schema = $2 and is_deleted = 'f'
         limit 1`,
        [m.cpf, schema],
      );
      if (existing[0]?.id) {
        cdpesId = existing[0].id;
        await updateCdpesFull(schema, cdpesId, m);
      }
    }

    if (cdpesId === undefined) {
      // Insert tenant-owned row even when the same CPF exists under another schema.
      const inserted = await sql<{ id: number }>(
        `insert into public.cdpes (
           cpf, nome, dtnasc, pai, mae, endlogr, endnum, endcompl, endbai, endcid, enduf, cep,
           email, celular, fone2, redsoc, sexo, escolar, estciv, ocupacao, owner_schema
         ) values (
           $1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19,$20,$21
         )
         returning id`,
        [
          m.cpf,
          m.nome,
          m.dtnasc,
          m.pai,
          m.mae,
          m.endlogr,
          m.endnum,
          m.endcompl,
          m.endbai,
          m.endcid,
          m.enduf,
          m.cep,
          m.email,
          m.celular,
          m.fone2,
          m.redsoc === null ? null : JSON.stringify(m.redsoc),
          m.sexo,
          m.escolar,
          m.estciv,
          m.ocupacao,
          schema,
        ],
      );
      cdpesId = inserted[0]?.id;
    }

    if (!cdpesId) {
      throw new Error("Falha ao gravar public.cdpes");
    }
    return { cdpesId };
  } catch (error) {
    return friendlyCdpesError(error);
  }
}

/** Update an existing active public.cdpes by id only if owned by caller's schema. */
export async function saveCdpesById(
  schema: string,
  cdpesId: number,
  input: CdpesInput,
): Promise<PessoaLookupMatch> {
  assertSchema(schema);
  const m = mapInput(input);
  try {
    const updated = await updateCdpesFull(schema, cdpesId, m);
    if (!updated) {
      throw new PortalHttpError(
        403,
        "Pessoa não encontrada ou sem permissão neste ambiente.",
      );
    }
  } catch (error) {
    return friendlyCdpesError(error);
  }
  const row = await getPessoaById(schema, cdpesId);
  if (!row) {
    throw new PortalHttpError(
      403,
      "Pessoa não encontrada ou sem permissão neste ambiente.",
    );
  }
  return row;
}

/**
 * Upsert public.cdpes (scoped to schema), then ensure an active link row in `{schema}.pessoa`
 * (sfragaadv / casarotaria only).
 */
export async function upsertCdpesAndLink(
  schema: string,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<{ cdpesId: number; linked: boolean }> {
  assertLinkSchema(schema);
  const by = trunc(createdBy, 80);
  const { cdpesId } = await upsertCdpes(schema, input);
  const linked = await ensurePessoaLink(schema, cdpesId, by);
  return { cdpesId, linked };
}

/** People visible to a schema: active local link + active cdpes (any owner_schema). */
export async function listLinkedPessoas(
  schema: string,
  limit = 50,
): Promise<LinkedPessoa[]> {
  assertLinkSchema(schema);
  const linkTable = `${schema}.pessoa`;
  const rows = await sql<LinkedPessoa>(
    `select ${CDPES_SELECT}, true as linked
     from ${linkTable} l
     join public.cdpes c on c.id = l.cdpes_id
     where l.is_deleted = 'f' and c.is_deleted = 'f'
     order by c.nome nulls last, c.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map(normalizeLinkedPessoa);
}

/** Soft-delete schema vínculo only — never public.cdpes. */
export async function softDeletePessoaLink(
  schema: string,
  cdpesId: number,
): Promise<boolean> {
  assertLinkSchema(schema);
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
  assertLinkSchema(schema);
  try {
    const rows = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from ${schema}.pessoa l
       join public.cdpes c on c.id = l.cdpes_id
       where l.is_deleted = 'f' and c.is_deleted = 'f'`,
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return null;
  }
}

function packLookupMatches(matches: PessoaLookupMatch[], truncated?: boolean) {
  if (matches.length === 0) {
    return { found: false as const, modo: "inclusao" as const, matches: [] };
  }
  if (matches.length === 1) {
    return { found: true as const, modo: "alteracao" as const, matches };
  }
  return {
    found: true as const,
    modo: "lista" as const,
    matches,
    ...(truncated ? { truncated: true } : {}),
  };
}

/**
 * Require an active `{schema}.pessoa` vínculo for `cdpesId` (any owner_schema).
 * Soft-delete is vínculo-only — foreign-owned cdpes rows stay valid when linked.
 */
export async function assertActivePessoaLink(
  schema: string,
  cdpesId: number,
  message: string,
): Promise<void> {
  assertLinkSchema(schema);
  const rows = await sql<{ id: number }>(
    `select c.id
     from ${schema}.pessoa l
     join public.cdpes c on c.id = l.cdpes_id
     where l.cdpes_id = $1
       and l.is_deleted = 'f'
       and c.is_deleted = 'f'
     limit 1`,
    [cdpesId],
  );
  if (!rows[0]) throw new PortalHttpError(400, message);
}

/**
 * Person lookup: CPF exact (digits-only) or nome softseek (ILIKE).
 * - lusefin: tenant-owned public.cdpes only (owner_schema='lusefin').
 * - sfragaadv/casarotaria:
 *   - default: shared softseek on non-deleted public.cdpes (any owner_schema);
 *     left-joins `{schema}.pessoa` for linked flag.
 *   - linkedOnly: INNER JOIN `{schema}.pessoa` — only people already cadastrados
 *     em Pessoas (any owner_schema). Use for Associados / domain pickers.
 * Empty-q listing is handled by GET /api/portal/pessoas (listLinkedPessoas).
 */
export async function lookupPessoa(
  schema: string,
  input: {
    by: "cpf" | "nome";
    q: string;
    /** When true (link schemas only): restrict to active `{schema}.pessoa` rows. */
    linkedOnly?: boolean;
  },
): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: PessoaLookupMatch[];
  truncated?: boolean;
}> {
  assertSchema(schema);
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe CPF ou nome para buscar.");

  // LuseFin entidades: stay on own owner_schema (no *.pessoa softseek screen).
  if (schema === "lusefin") {
    if (input.by === "cpf") {
      const cpf = requireValidCpf(q);
      const rows = await sql<PessoaLookupMatch>(
        `select ${CDPES_SELECT}, true as linked
         from public.cdpes c
         where c.is_deleted = 'f' and c.owner_schema = $1 and c.cpf = $2
         limit 1`,
        [schema, cpf],
      );
      return packLookupMatches(rows.map(normalizeLinkedPessoa));
    }

    const pattern = `%${escapeLike(q)}%`;
    const limit = 40;
    const rows = await sql<PessoaLookupMatch>(
      `select ${CDPES_SELECT}, true as linked
       from public.cdpes c
       where c.is_deleted = 'f'
         and c.owner_schema = $1
         and c.nome ilike $2 escape '\\'
       order by c.nome nulls last, c.id
       limit $3`,
      [schema, pattern, limit + 1],
    );
    const truncated = rows.length > limit;
    return packLookupMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedPessoa),
      truncated,
    );
  }

  assertLinkSchema(schema);
  const linkTable = `${schema}.pessoa`;

  // Domain pickers (Associados, etc.): only people already in Pessoas.
  if (input.linkedOnly) {
    const linkedFrom = `from ${linkTable} l
      join public.cdpes c on c.id = l.cdpes_id`;
    const linkedWhere = `l.is_deleted = 'f' and c.is_deleted = 'f'`;
    const linkedOrder = `order by c.nome nulls last, c.id`;

    if (input.by === "cpf") {
      const cpf = requireValidCpf(q);
      const limit = 40;
      const rows = await sql<PessoaLookupMatch>(
        `select ${CDPES_SELECT}, true as linked
         ${linkedFrom}
         where ${linkedWhere} and c.cpf = $1
         ${linkedOrder}
         limit $2`,
        [cpf, limit + 1],
      );
      const truncated = rows.length > limit;
      return packLookupMatches(
        (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedPessoa),
        truncated,
      );
    }

    const pattern = `%${escapeLike(q)}%`;
    const limit = 40;
    const rows = await sql<PessoaLookupMatch>(
      `select ${CDPES_SELECT}, true as linked
       ${linkedFrom}
       where ${linkedWhere} and c.nome ilike $1 escape '\\'
       ${linkedOrder}
       limit $2`,
      [pattern, limit + 1],
    );
    const truncated = rows.length > limit;
    return packLookupMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedPessoa),
      truncated,
    );
  }

  const sharedFrom = `from public.cdpes c
    left join ${linkTable} l on l.cdpes_id = c.id and l.is_deleted = 'f'`;
  const linkedExpr = `(l.cdpes_id is not null) as linked`;
  const preferOwn = `order by (c.owner_schema = $1) desc, (l.cdpes_id is not null) desc, c.nome nulls last, c.id`;

  if (input.by === "cpf") {
    const cpf = requireValidCpf(q);
    const limit = 40;
    const rows = await sql<PessoaLookupMatch>(
      `select ${CDPES_SELECT}, ${linkedExpr}
       ${sharedFrom}
       where c.is_deleted = 'f' and c.cpf = $2
       ${preferOwn}
       limit $3`,
      [schema, cpf, limit + 1],
    );
    const truncated = rows.length > limit;
    return packLookupMatches(
      (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedPessoa),
      truncated,
    );
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<PessoaLookupMatch>(
    `select ${CDPES_SELECT}, ${linkedExpr}
     ${sharedFrom}
     where c.is_deleted = 'f'
       and c.nome ilike $2 escape '\\'
     ${preferOwn}
     limit $3`,
    [schema, pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  return packLookupMatches(
    (truncated ? rows.slice(0, limit) : rows).map(normalizeLinkedPessoa),
    truncated,
  );
}

export async function getPessoaById(
  schema: string,
  cdpesId: number,
): Promise<PessoaLookupMatch | null> {
  assertSchema(schema);

  if (schema === "lusefin") {
    const rows = await sql<PessoaLookupMatch>(
      `select ${CDPES_SELECT}, true as linked
       from public.cdpes c
       where c.id = $1 and c.owner_schema = $2 and c.is_deleted = 'f'
       limit 1`,
      [cdpesId, schema],
    );
    return rows[0] ? normalizeLinkedPessoa(rows[0]) : null;
  }

  assertLinkSchema(schema);
  const linkTable = `${schema}.pessoa`;
  const rows = await sql<PessoaLookupMatch>(
    `select ${CDPES_SELECT}, (l.cdpes_id is not null) as linked
     from public.cdpes c
     left join ${linkTable} l on l.cdpes_id = c.id and l.is_deleted = 'f'
     where c.id = $1 and c.is_deleted = 'f'
     limit 1`,
    [cdpesId],
  );
  return rows[0] ? normalizeLinkedPessoa(rows[0]) : null;
}

/**
 * Save by cdpes id for link-table schemas (casarotaria / sfragaadv):
 * - Own owner_schema: update cdpes fields + ensure vínculo (may consolidate CPF stub).
 * - Foreign owner_schema: ensure vínculo only — never update/steal/soft-delete foreign cdpes.
 * Softseek may open a form for an unlinked shared row; first save creates the vínculo.
 */
export async function savePessoaById(
  schema: string,
  cdpesId: number,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<PessoaLookupMatch> {
  assertLinkSchema(schema);
  const by = trunc(createdBy, 80);

  const existing = await getPessoaById(schema, cdpesId);
  if (!existing) {
    throw new PortalHttpError(
      404,
      "Pessoa não encontrada ou sem permissão neste ambiente.",
    );
  }

  // Shared cadastro not owned by this schema: vínculo only (no steal / no field write).
  if (existing.owner_schema !== schema) {
    await ensurePessoaLink(schema, cdpesId, by);
    const linked = await getPessoaById(schema, cdpesId);
    if (!linked) {
      throw new PortalHttpError(
        404,
        "Pessoa não encontrada ou sem permissão neste ambiente.",
      );
    }
    return linked;
  }

  const m = mapInput(input);
  let targetId = cdpesId;

  if (m.cpf) {
    const byCpf = await sql<{ id: number }>(
      `select id from public.cdpes
       where cpf = $1 and owner_schema = $2 and is_deleted = 'f'
       limit 1`,
      [m.cpf, schema],
    );
    const existingId = byCpf[0]?.id;
    if (existingId && existingId !== cdpesId) {
      targetId = existingId;
      if (existing.linked) {
        await softDeletePessoaLink(schema, cdpesId);
      }
    }
  }

  try {
    const updated = await updateCdpesFull(schema, targetId, m);
    if (!updated) {
      throw new PortalHttpError(
        403,
        "Pessoa não encontrada ou sem permissão neste ambiente.",
      );
    }
  } catch (error) {
    return friendlyCdpesError(error);
  }

  await ensurePessoaLink(schema, targetId, by);
  const row = await getPessoaById(schema, targetId);
  if (!row) {
    throw new PortalHttpError(
      403,
      "Pessoa não encontrada ou sem permissão neste ambiente.",
    );
  }
  return row;
}

export async function listEscolaridades(): Promise<
  { id: number; escol: string }[]
> {
  return sql<{ id: number; escol: string }>(
    `select id, escol from public.tbescol
     where is_deleted = 'f'
     order by id`,
  );
}

export async function listEstadosCivis(): Promise<{ id: number; eciv: string }[]> {
  return sql<{ id: number; eciv: string }>(
    `select id, eciv from public.tbestciv
     where is_deleted = 'f'
     order by id`,
  );
}

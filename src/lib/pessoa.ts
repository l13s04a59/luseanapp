import { isValidCpf, requireValidCpf } from "./br-docs";
import { sql } from "./db";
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
  email?: string | null;
  celular?: string | null;
  fone2?: string | null;
  redsoc?: string | null;
  sexo?: string | null;
  escolar?: number | string | null;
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
  email: string | null;
  celular: string | null;
  fone2: string | null;
  redsoc: unknown;
  sexo: string | null;
  escolar: number | null;
  ocupacao: string | null;
};

export type PessoaLookupMatch = LinkedPessoa;

const CDPES_SELECT = `
  c.id as cdpes_id, c.cpf, c.nome, c.dtnasc::text as dtnasc,
  c.pai, c.mae, c.endlogr, c.endnum, c.endcompl, c.endbai, c.endcid, c.enduf,
  c.email, c.celular, c.fone2, c.redsoc, c.sexo, c.escolar, c.ocupacao
`;

function assertSchema(schema: string): asserts schema is PortalSchemaId {
  if (!(PORTAL_SCHEMA_IDS as readonly string[]).includes(schema)) {
    throw new Error(`schema inválido: ${schema}`);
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

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw new Error("Data de nascimento inválida (use YYYY-MM-DD).");
  }
  return s;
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
  const nome = trunc(input.nome, 40);
  if (!nome && !cpf) {
    throw new Error("Informe ao menos nome ou CPF.");
  }
  return {
    cpf,
    nome,
    dtnasc: normalizeDate(input.dtnasc ?? null),
    pai: trunc(input.pai, 40),
    mae: trunc(input.mae, 40),
    endlogr: trunc(input.endlogr, 20),
    endnum: trunc(input.endnum, 10),
    endcompl: trunc(input.endcompl, 10),
    endbai: trunc(input.endbai, 20),
    endcid: trunc(input.endcid, 30),
    enduf: trunc(input.enduf, 2),
    email: trunc(input.email, 40),
    celular: trunc(input.celular, 20),
    fone2: trunc(input.fone2, 20),
    redsoc: normalizeRedsoc(input.redsoc ?? null),
    sexo: normalizeSexo(input.sexo ?? null),
    escolar: normalizeEscolar(input.escolar ?? null),
    ocupacao: trunc(input.ocupacao, 20),
  };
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

async function updateCdpesFull(cdpesId: number, m: ReturnType<typeof mapInput>) {
  await sql(
    `update public.cdpes set
       cpf = coalesce($2, cpf),
       nome = coalesce($3, nome),
       dtnasc = coalesce($4::date, dtnasc),
       pai = coalesce($5, pai),
       mae = coalesce($6, mae),
       endlogr = coalesce($7, endlogr),
       endnum = coalesce($8, endnum),
       endcompl = coalesce($9, endcompl),
       endbai = coalesce($10, endbai),
       endcid = coalesce($11, endcid),
       enduf = coalesce($12, enduf),
       email = coalesce($13, email),
       celular = coalesce($14, celular),
       fone2 = coalesce($15, fone2),
       redsoc = coalesce($16::jsonb, redsoc),
       sexo = coalesce($17, sexo),
       escolar = coalesce($18, escolar),
       ocupacao = coalesce($19, ocupacao)
     where id = $1 and is_deleted = 'f'`,
    [
      cdpesId,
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
      m.email,
      m.celular,
      m.fone2,
      m.redsoc === null ? null : JSON.stringify(m.redsoc),
      m.sexo,
      m.escolar,
      m.ocupacao,
    ],
  );
}

/**
 * Upsert public.cdpes by CPF when present; otherwise insert a new row.
 * Then ensure an active link row in `{schema}.pessoa`.
 * Never soft-deletes public.cdpes.
 */
export async function upsertCdpesAndLink(
  schema: string,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<{ cdpesId: number; linked: boolean }> {
  assertSchema(schema);
  const m = mapInput(input);
  const by = trunc(createdBy, 80);

  let cdpesId: number | undefined;

  if (m.cpf) {
    const existing = await sql<{ id: number }>(
      `select id from public.cdpes
       where cpf = $1 and is_deleted = 'f'
       limit 1`,
      [m.cpf],
    );
    if (existing[0]?.id) {
      cdpesId = existing[0].id;
      await updateCdpesFull(cdpesId, m);
    }
  }

  if (cdpesId === undefined) {
    const inserted = await sql<{ id: number }>(
      `insert into public.cdpes (
         cpf, nome, dtnasc, pai, mae, endlogr, endnum, endcompl, endbai, endcid, enduf,
         email, celular, fone2, redsoc, sexo, escolar, ocupacao
       ) values (
         $1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18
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
        m.email,
        m.celular,
        m.fone2,
        m.redsoc === null ? null : JSON.stringify(m.redsoc),
        m.sexo,
        m.escolar,
        m.ocupacao,
      ],
    );
    cdpesId = inserted[0]?.id;
  }

  if (!cdpesId) {
    throw new Error("Falha ao gravar public.cdpes");
  }

  const linked = await ensurePessoaLink(schema, cdpesId, by);
  return { cdpesId, linked };
}

/** People visible to a schema: active local link + active cdpes (full public row). */
export async function listLinkedPessoas(
  schema: string,
  limit = 50,
): Promise<LinkedPessoa[]> {
  assertSchema(schema);
  const linkTable = `${schema}.pessoa`;
  return sql<LinkedPessoa>(
    `select ${CDPES_SELECT}
     from ${linkTable} p
     join public.cdpes c on c.id = p.cdpes_id
     where p.is_deleted = 'f' and c.is_deleted = 'f'
     order by c.nome nulls last, c.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

/** Soft-delete schema vínculo only — never public.cdpes. */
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

/**
 * Person lookup for any portal schema: CPF exact or nome softseek (ILIKE).
 * Softseek searches shared public.cdpes to avoid duplicate cadastros.
 * Returns full public.cdpes fields.
 */
export async function lookupPessoa(
  schema: string,
  input: {
    by: "cpf" | "nome";
    q: string;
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

  if (input.by === "cpf") {
    const cpf = requireValidCpf(q);
    const rows = await sql<PessoaLookupMatch>(
      `select ${CDPES_SELECT}
       from public.cdpes c
       where c.is_deleted = 'f' and c.cpf = $1
       limit 1`,
      [cpf],
    );
    if (rows[0]) {
      return { found: true, modo: "alteracao", matches: rows };
    }
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<PessoaLookupMatch>(
    `select ${CDPES_SELECT}
     from public.cdpes c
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

/** @deprecated Use lookupPessoa — kept as alias for LuseFin call sites. */
export async function lookupPessoaLusefin(input: {
  by: "cpf" | "nome";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: PessoaLookupMatch[];
  truncated?: boolean;
}> {
  return lookupPessoa("lusefin", input);
}

export async function getPessoaLusefinById(
  cdpesId: number,
): Promise<PessoaLookupMatch | null> {
  const rows = await sql<PessoaLookupMatch>(
    `select ${CDPES_SELECT}
     from public.cdpes c
     where c.id = $1 and c.is_deleted = 'f'
     limit 1`,
    [cdpesId],
  );
  return rows[0] ?? null;
}

/** Update existing cdpes by id + ensure schema.pessoa link (no public soft-delete). */
export async function savePessoaById(
  schema: string,
  cdpesId: number,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<PessoaLookupMatch> {
  assertSchema(schema);
  const m = mapInput(input);
  const by = trunc(createdBy, 80);
  await updateCdpesFull(cdpesId, m);
  await ensurePessoaLink(schema, cdpesId, by);
  const row = await getPessoaLusefinById(cdpesId);
  if (!row) throw new Error("Pessoa não encontrada após gravar.");
  return row;
}

/** @deprecated prefer savePessoaById */
export async function savePessoaLusefinById(
  cdpesId: number,
  input: CdpesInput,
  createdBy?: string | null,
): Promise<PessoaLookupMatch> {
  return savePessoaById("lusefin", cdpesId, input, createdBy);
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

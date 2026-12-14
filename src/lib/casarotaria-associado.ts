import {
  parseCargo,
  parseOptionalDate,
  parseTfFlag,
  toPositiveInt,
  type Cargo,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type AssociadoRow = {
  id: number;
  cdpes_id: number;
  clube_id: number;
  cargo: Cargo;
  dtposse: string | null;
  ativo: "t" | "f";
  observacoes: string | null;
  pessoa_nome: string | null;
  pessoa_cpf: string | null;
  clube_nome: string | null;
  clube_sigla: string | null;
};

const SELECT = `
  a.id, a.cdpes_id, a.clube_id, a.cargo, a.dtposse::text as dtposse,
  a.ativo, a.observacoes,
  c.nome as pessoa_nome, c.cpf as pessoa_cpf,
  cl.nome as clube_nome, cl.sigla as clube_sigla
`;

const FROM = `
  from casarotaria.associado a
  join public.cdpes c on c.id = a.cdpes_id
  join casarotaria.clube cl on cl.id = a.clube_id
`;

async function assertCasarotariaPessoa(cdpesId: number): Promise<void> {
  const rows = await sql<{ id: number }>(
    `select c.id
     from casarotaria.pessoa p
     join public.cdpes c on c.id = p.cdpes_id
     where p.cdpes_id = $1
       and p.is_deleted = 'f'
       and c.is_deleted = 'f'
       and c.owner_schema = 'casarotaria'
     limit 1`,
    [cdpesId],
  );
  if (!rows[0]) {
    throw new PortalHttpError(
      400,
      "Pessoa deve estar cadastrada em Pessoas (casarotaria) antes de ser associado.",
    );
  }
}

async function assertClubeAtivo(clubeId: number): Promise<void> {
  const rows = await sql<{ id: number }>(
    `select id from casarotaria.clube
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [clubeId],
  );
  if (!rows[0]) throw new PortalHttpError(400, "Clube não encontrado.");
}

async function fetchById(id: number): Promise<AssociadoRow | null> {
  const rows = await sql<AssociadoRow>(
    `select ${SELECT} ${FROM}
     where a.id = $1 and a.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listAssociados(limit = 100): Promise<AssociadoRow[]> {
  return sql<AssociadoRow>(
    `select ${SELECT} ${FROM}
     where a.is_deleted = 'f'
     order by c.nome nulls last, a.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

/** Key: cdpes_id + clube_id, or softseek by pessoa nome/CPF. */
export async function lookupAssociado(input: {
  by: "chave" | "nome" | "cpf";
  cdpes_id?: unknown;
  clube_id?: unknown;
  q?: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: AssociadoRow[];
  truncated?: boolean;
}> {
  if (input.by === "chave") {
    const cdpesId = toPositiveInt(input.cdpes_id, "Pessoa");
    const clubeId = toPositiveInt(input.clube_id, "Clube");
    await assertCasarotariaPessoa(cdpesId);
    await assertClubeAtivo(clubeId);
    const rows = await sql<AssociadoRow>(
      `select ${SELECT} ${FROM}
       where a.is_deleted = 'f' and a.cdpes_id = $1 and a.clube_id = $2
       limit 1`,
      [cdpesId, clubeId],
    );
    if (rows[0]) return { found: true, modo: "alteracao", matches: rows };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe CPF ou nome para buscar associado.");

  if (input.by === "cpf") {
    const digits = q.replace(/\D/g, "");
    if (digits.length !== 11) throw new Error("CPF deve ter 11 dígitos.");
    const rows = await sql<AssociadoRow>(
      `select ${SELECT} ${FROM}
       where a.is_deleted = 'f' and c.cpf = $1
       order by cl.nome, a.id
       limit 40`,
      [digits],
    );
    if (rows.length === 0) return { found: false, modo: "inclusao", matches: [] };
    if (rows.length === 1) return { found: true, modo: "alteracao", matches: rows };
    return { found: true, modo: "lista", matches: rows };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<AssociadoRow>(
    `select ${SELECT} ${FROM}
     where a.is_deleted = 'f' and c.nome ilike $1 escape '\\'
     order by c.nome, a.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveAssociado(input: {
  id?: unknown;
  cdpes_id: unknown;
  clube_id: unknown;
  cargo: unknown;
  dtposse?: unknown;
  ativo?: unknown;
  observacoes?: unknown;
  createdBy?: string | null;
}): Promise<AssociadoRow> {
  const cdpesId = toPositiveInt(input.cdpes_id, "Pessoa");
  const clubeId = toPositiveInt(input.clube_id, "Clube");
  const cargo = parseCargo(input.cargo);
  let dtposse = parseOptionalDate(input.dtposse, "Data de posse");
  if (cargo === "Sem Cargo") dtposse = null;
  else if (!dtposse) {
    // posse optional even with cargo (Base44 only hides field for Sem Cargo)
  }
  const ativo = parseTfFlag(input.ativo, "Ativo", "t");
  const observacoes = trunc(input.observacoes == null ? null : String(input.observacoes), 2000);
  const by = trunc(input.createdBy, 80);

  await assertCasarotariaPessoa(cdpesId);
  await assertClubeAtivo(clubeId);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Associado");
    const rows = await sql<{ id: number }>(
      `update casarotaria.associado
       set cdpes_id = $2, clube_id = $3, cargo = $4, dtposse = $5::date,
           ativo = $6, observacoes = $7, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [id, cdpesId, clubeId, cargo, dtposse, ativo, observacoes],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Associado não encontrado.");
    return (await fetchById(id))!;
  }

  const clash = await sql<{ id: number }>(
    `select id from casarotaria.associado
     where is_deleted = 'f' and cdpes_id = $1 and clube_id = $2
     limit 1`,
    [cdpesId, clubeId],
  );
  if (clash[0]) {
    throw new PortalHttpError(
      409,
      "Já existe associado ativo para esta pessoa neste clube. Busque pela chave para alterar.",
    );
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.associado
       (cdpes_id, clube_id, cargo, dtposse, ativo, observacoes, created_by)
     values ($1, $2, $3, $4::date, $5, $6, $7)
     returning id`,
    [cdpesId, clubeId, cargo, dtposse, ativo, observacoes, by],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteAssociado(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Associado");
  const deps = await sql<{ n: string | number }>(
    `select count(*)::int as n from casarotaria.familiar
     where associado_id = $1 and is_deleted = 'f'`,
    [id],
  );
  if (Number(deps[0]?.n ?? 0) > 0) {
    throw new PortalHttpError(
      409,
      "Associado possui familiares ativos. Exclua os familiares antes.",
    );
  }
  const rows = await sql<{ id: number }>(
    `update casarotaria.associado
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

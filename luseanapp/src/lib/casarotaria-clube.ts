import {
  parseTfFlag,
  toPositiveInt,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type ClubeRow = {
  id: number;
  nome: string;
  sigla: string | null;
  ativo: "t" | "f";
};

const SELECT = `id, nome, sigla, ativo`;

export async function listClubes(limit = 100): Promise<ClubeRow[]> {
  return sql<ClubeRow>(
    `select ${SELECT}
     from casarotaria.clube
     where is_deleted = 'f'
     order by nome, id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function getClubeById(id: number): Promise<ClubeRow | null> {
  const rows = await sql<ClubeRow>(
    `select ${SELECT}
     from casarotaria.clube
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Key: sigla exact (case-insensitive) or nome softseek. */
export async function lookupClube(input: {
  by: "sigla" | "nome";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: ClubeRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe sigla ou nome do clube.");

  if (input.by === "sigla") {
    const sigla = trunc(q, 16);
    if (!sigla) throw new Error("Sigla inválida.");
    const rows = await sql<ClubeRow>(
      `select ${SELECT}
       from casarotaria.clube
       where is_deleted = 'f' and upper(sigla) = upper($1)
       limit 1`,
      [sigla],
    );
    if (rows[0]) return { found: true, modo: "alteracao", matches: rows };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<ClubeRow>(
    `select ${SELECT}
     from casarotaria.clube
     where is_deleted = 'f' and nome ilike $1 escape '\\'
     order by nome, id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveClube(input: {
  id?: unknown;
  nome: unknown;
  sigla?: unknown;
  ativo?: unknown;
  createdBy?: string | null;
}): Promise<ClubeRow> {
  const nome = trunc(String(input.nome ?? ""), 120);
  if (!nome) throw new Error("Nome do clube é obrigatório.");
  const sigla = trunc(input.sigla == null ? null : String(input.sigla), 16);
  const ativo = parseTfFlag(input.ativo, "Ativo", "t");
  const by = trunc(input.createdBy, 80);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Clube");
    const rows = await sql<ClubeRow>(
      `update casarotaria.clube
       set nome = $2, sigla = $3, ativo = $4, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning ${SELECT}`,
      [id, nome, sigla, ativo],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Clube não encontrado.");
    return rows[0];
  }

  if (sigla) {
    const clash = await sql<{ id: number }>(
      `select id from casarotaria.clube
       where is_deleted = 'f' and upper(sigla) = upper($1)
       limit 1`,
      [sigla],
    );
    if (clash[0]) {
      throw new PortalHttpError(409, `Já existe clube com a sigla ${sigla}.`);
    }
  }

  const rows = await sql<ClubeRow>(
    `insert into casarotaria.clube (nome, sigla, ativo, created_by)
     values ($1, $2, $3, $4)
     returning ${SELECT}`,
    [nome, sigla, ativo, by],
  );
  return rows[0]!;
}

export async function softDeleteClube(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Clube");
  const linked = await sql<{ n: string | number }>(
    `select count(*)::int as n from casarotaria.associado
     where clube_id = $1 and is_deleted = 'f'`,
    [id],
  );
  if (Number(linked[0]?.n ?? 0) > 0) {
    throw new PortalHttpError(
      409,
      "Clube possui associados ativos. Inative ou remova os associados antes.",
    );
  }
  const agenda = await sql<{ n: string | number }>(
    `select count(*)::int as n from casarotaria.agenda
     where clube_id = $1 and is_deleted = 'f' and status = 'agendado'`,
    [id],
  );
  if (Number(agenda[0]?.n ?? 0) > 0) {
    throw new PortalHttpError(
      409,
      "Clube possui agendamentos ativos. Cancele-os antes de excluir.",
    );
  }
  const rows = await sql<{ id: number }>(
    `update casarotaria.clube
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

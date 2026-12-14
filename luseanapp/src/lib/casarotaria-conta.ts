import {
  parseContaTipo,
  parseRequiredMoney,
  parseTfFlag,
  toPositiveInt,
  type ContaTipo,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type ContaRow = {
  id: number;
  nome: string;
  tipo: ContaTipo;
  banco_nome: string | null;
  saldo_inicial: string;
  ativo: "t" | "f";
};

const SELECT = `id, nome, tipo, banco_nome, saldo_inicial::text as saldo_inicial, ativo`;

export async function listContas(limit = 100): Promise<ContaRow[]> {
  return sql<ContaRow>(
    `select ${SELECT}
     from casarotaria.conta
     where is_deleted = 'f'
     order by nome, id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function getContaById(id: number): Promise<ContaRow | null> {
  const rows = await sql<ContaRow>(
    `select ${SELECT}
     from casarotaria.conta
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Key: nome exact (case-insensitive) or softseek. */
export async function lookupConta(input: {
  by: "nome" | "id";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: ContaRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe o nome ou id da conta.");

  if (input.by === "id") {
    const id = toPositiveInt(q, "Conta");
    const row = await getContaById(id);
    if (row) return { found: true, modo: "alteracao", matches: [row] };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const exact = await sql<ContaRow>(
    `select ${SELECT}
     from casarotaria.conta
     where is_deleted = 'f' and lower(nome) = lower($1)
     limit 1`,
    [trunc(q, 120)],
  );
  if (exact[0]) return { found: true, modo: "alteracao", matches: exact };

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<ContaRow>(
    `select ${SELECT}
     from casarotaria.conta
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

export async function saveConta(input: {
  id?: unknown;
  nome: unknown;
  tipo: unknown;
  banco_nome?: unknown;
  saldo_inicial?: unknown;
  ativo?: unknown;
  createdBy?: string | null;
}): Promise<ContaRow> {
  const nome = trunc(String(input.nome ?? ""), 120);
  if (!nome) throw new Error("Nome da conta é obrigatório.");
  const tipo = parseContaTipo(input.tipo);
  const bancoNome = trunc(
    input.banco_nome == null ? null : String(input.banco_nome),
    120,
  );
  const saldo =
    input.saldo_inicial == null || String(input.saldo_inicial).trim() === ""
      ? "0.00"
      : parseRequiredMoney(input.saldo_inicial, "Saldo inicial");
  const ativo = parseTfFlag(input.ativo, "Ativo", "t");
  const by = trunc(input.createdBy, 80);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Conta");
    const rows = await sql<ContaRow>(
      `update casarotaria.conta
       set nome = $2, tipo = $3, banco_nome = $4, saldo_inicial = $5::numeric,
           ativo = $6, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning ${SELECT}`,
      [id, nome, tipo, bancoNome, saldo, ativo],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Conta não encontrada.");
    return rows[0];
  }

  const clash = await sql<{ id: number }>(
    `select id from casarotaria.conta
     where is_deleted = 'f' and lower(nome) = lower($1)
     limit 1`,
    [nome],
  );
  if (clash[0]) {
    throw new PortalHttpError(
      409,
      "Já existe conta ativa com este nome. Busque pela chave para alterar.",
    );
  }

  const rows = await sql<ContaRow>(
    `insert into casarotaria.conta
       (nome, tipo, banco_nome, saldo_inicial, ativo, created_by)
     values ($1, $2, $3, $4::numeric, $5, $6)
     returning ${SELECT}`,
    [nome, tipo, bancoNome, saldo, ativo, by],
  );
  return rows[0]!;
}

export async function softDeleteConta(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Conta");
  const linked = await sql<{ n: string | number }>(
    `select count(*)::int as n from casarotaria.lancamento
     where conta_id = $1 and is_deleted = 'f'`,
    [id],
  );
  if (Number(linked[0]?.n ?? 0) > 0) {
    throw new PortalHttpError(
      409,
      "Conta possui lançamentos ativos. Exclua os lançamentos antes.",
    );
  }
  const rows = await sql<{ id: number }>(
    `update casarotaria.conta
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

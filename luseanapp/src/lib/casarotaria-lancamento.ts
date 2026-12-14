import {
  parseLancamentoTipo,
  parseOptionalDate,
  parseRequiredMoney,
  parseTipocad,
  toPositiveInt,
  type LancamentoTipo,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type LancamentoRow = {
  id: number;
  data: string;
  tipo: LancamentoTipo;
  descricao: string;
  valor: string;
  conta_id: number;
  tipocad: "F" | "J" | null;
  cdpes_id: number | null;
  cdemp_id: number | null;
  origem_destino: string;
  categoria: string | null;
  conta_nome: string | null;
  parte_nome: string | null;
};

const SELECT = `
  l.id, l.data::text as data, l.tipo, l.descricao, l.valor::text as valor,
  l.conta_id, l.tipocad, l.cdpes_id, l.cdemp_id, l.origem_destino, l.categoria,
  c.nome as conta_nome,
  case
    when l.tipocad = 'F' then p.nome
    when l.tipocad = 'J' then coalesce(e.nome_fantasia, e.razao_social)
    else null
  end as parte_nome
`;

const FROM = `
  from casarotaria.lancamento l
  join casarotaria.conta c on c.id = l.conta_id
  left join public.cdpes p on l.tipocad = 'F' and p.id = l.cdpes_id
  left join public.cdemp e on l.tipocad = 'J' and e.id = l.cdemp_id
`;

async function assertConta(contaId: number): Promise<void> {
  const rows = await sql<{ id: number }>(
    `select id from casarotaria.conta
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [contaId],
  );
  if (!rows[0]) throw new PortalHttpError(400, "Conta não encontrada.");
}

async function assertParte(
  tipocad: "F" | "J" | null,
  cdpesId: number | null,
  cdempId: number | null,
): Promise<void> {
  if (!tipocad) return;
  if (tipocad === "F") {
    const rows = await sql<{ id: number }>(
      `select c.id
       from casarotaria.pessoa l
       join public.cdpes c on c.id = l.cdpes_id
       where l.cdpes_id = $1 and l.is_deleted = 'f'
         and c.is_deleted = 'f' and c.owner_schema = 'casarotaria'
       limit 1`,
      [cdpesId],
    );
    if (!rows[0]) {
      throw new PortalHttpError(
        400,
        "Pessoa deve estar cadastrada em Pessoas (casarotaria).",
      );
    }
    return;
  }
  const rows = await sql<{ id: number }>(
    `select c.id
     from casarotaria.empresa l
     join public.cdemp c on c.id = l.cdemp_id
     where l.cdemp_id = $1 and l.is_deleted = 'f'
       and c.is_deleted = 'f' and c.owner_schema = 'casarotaria'
     limit 1`,
    [cdempId],
  );
  if (!rows[0]) {
    throw new PortalHttpError(
      400,
      "Empresa deve estar cadastrada em Empresas (casarotaria).",
    );
  }
}

async function fetchById(id: number): Promise<LancamentoRow | null> {
  const rows = await sql<LancamentoRow>(
    `select ${SELECT} ${FROM}
     where l.id = $1 and l.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listLancamentos(limit = 100): Promise<LancamentoRow[]> {
  return sql<LancamentoRow>(
    `select ${SELECT} ${FROM}
     where l.is_deleted = 'f'
     order by l.data desc, l.id desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function sumLiquido(): Promise<string> {
  const rows = await sql<{ liquido: string | null }>(
    `select coalesce(
       sum(case when tipo = 'entrada' then valor else -valor end),
       0
     )::text as liquido
     from casarotaria.lancamento
     where is_deleted = 'f'`,
  );
  return rows[0]?.liquido ?? "0";
}

/** Key: id, or softseek by descrição. */
export async function lookupLancamento(input: {
  by: "id" | "descricao";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: LancamentoRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe o id ou a descrição do lançamento.");

  if (input.by === "id") {
    const id = toPositiveInt(q, "Lançamento");
    const row = await fetchById(id);
    if (row) return { found: true, modo: "alteracao", matches: [row] };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<LancamentoRow>(
    `select ${SELECT} ${FROM}
     where l.is_deleted = 'f' and l.descricao ilike $1 escape '\\'
     order by l.data desc, l.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveLancamento(input: {
  id?: unknown;
  data: unknown;
  tipo: unknown;
  descricao: unknown;
  valor: unknown;
  conta_id: unknown;
  tipocad?: unknown;
  cdpes_id?: unknown;
  cdemp_id?: unknown;
  origem_destino: unknown;
  categoria?: unknown;
  createdBy?: string | null;
}): Promise<LancamentoRow> {
  const data = parseOptionalDate(input.data, "Data");
  if (!data) throw new Error("Data é obrigatória.");
  const tipo = parseLancamentoTipo(input.tipo);
  const descricao = trunc(String(input.descricao ?? ""), 300);
  if (!descricao) throw new Error("Descrição é obrigatória.");
  const valor = parseRequiredMoney(input.valor, "Valor");
  const contaId = toPositiveInt(input.conta_id, "Conta");
  const origem = trunc(String(input.origem_destino ?? ""), 200);
  if (!origem) throw new Error("Origem/destino é obrigatório.");
  const categoria = trunc(
    input.categoria == null ? null : String(input.categoria),
    80,
  );
  const by = trunc(input.createdBy, 80);

  let tipocad: "F" | "J" | null = null;
  let cdpesId: number | null = null;
  let cdempId: number | null = null;
  if (input.tipocad != null && String(input.tipocad).trim() !== "") {
    tipocad = parseTipocad(input.tipocad);
    if (tipocad === "F") {
      cdpesId = toPositiveInt(input.cdpes_id, "Pessoa");
    } else {
      cdempId = toPositiveInt(input.cdemp_id, "Empresa");
    }
  }

  await assertConta(contaId);
  await assertParte(tipocad, cdpesId, cdempId);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Lançamento");
    const rows = await sql<{ id: number }>(
      `update casarotaria.lancamento
       set data = $2::date, tipo = $3, descricao = $4, valor = $5::numeric,
           conta_id = $6, tipocad = $7, cdpes_id = $8, cdemp_id = $9,
           origem_destino = $10, categoria = $11, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [
        id,
        data,
        tipo,
        descricao,
        valor,
        contaId,
        tipocad,
        cdpesId,
        cdempId,
        origem,
        categoria,
      ],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Lançamento não encontrado.");
    return (await fetchById(id))!;
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.lancamento
       (data, tipo, descricao, valor, conta_id, tipocad, cdpes_id, cdemp_id,
        origem_destino, categoria, created_by)
     values ($1::date, $2, $3, $4::numeric, $5, $6, $7, $8, $9, $10, $11)
     returning id`,
    [
      data,
      tipo,
      descricao,
      valor,
      contaId,
      tipocad,
      cdpesId,
      cdempId,
      origem,
      categoria,
      by,
    ],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteLancamento(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Lançamento");
  const rows = await sql<{ id: number }>(
    `update casarotaria.lancamento
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

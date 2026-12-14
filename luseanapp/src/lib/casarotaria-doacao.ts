import {
  parseDoacaoTipo,
  parseOptionalDate,
  parseOptionalMoney,
  parseRequiredMoney,
  toPositiveInt,
  type DoacaoTipo,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type DoacaoRow = {
  id: number;
  data: string;
  tipo: DoacaoTipo;
  doador_cdpes_id: number;
  descricao: string;
  quantidade: string | null;
  unidade: string | null;
  valor_estimado: string | null;
  destino: string;
  doador_nome: string | null;
  doador_cpf: string | null;
};

const SELECT = `
  d.id, d.data::text as data, d.tipo, d.doador_cdpes_id, d.descricao,
  d.quantidade::text as quantidade, d.unidade,
  d.valor_estimado::text as valor_estimado, d.destino,
  p.nome as doador_nome, p.cpf as doador_cpf
`;

const FROM = `
  from casarotaria.doacao d
  join public.cdpes p on p.id = d.doador_cdpes_id
`;

async function assertDoador(cdpesId: number): Promise<void> {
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
      "Doador deve estar cadastrado em Pessoas (casarotaria).",
    );
  }
}

async function fetchById(id: number): Promise<DoacaoRow | null> {
  const rows = await sql<DoacaoRow>(
    `select ${SELECT} ${FROM}
     where d.id = $1 and d.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listDoacoes(limit = 100): Promise<DoacaoRow[]> {
  return sql<DoacaoRow>(
    `select ${SELECT} ${FROM}
     where d.is_deleted = 'f'
     order by d.data desc, d.id desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

/** Key: id, or softseek by descrição. */
export async function lookupDoacao(input: {
  by: "id" | "descricao";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: DoacaoRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe o id ou a descrição da doação.");

  if (input.by === "id") {
    const id = toPositiveInt(q, "Doação");
    const row = await fetchById(id);
    if (row) return { found: true, modo: "alteracao", matches: [row] };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<DoacaoRow>(
    `select ${SELECT} ${FROM}
     where d.is_deleted = 'f' and d.descricao ilike $1 escape '\\'
     order by d.data desc, d.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveDoacao(input: {
  id?: unknown;
  data: unknown;
  tipo: unknown;
  doador_cdpes_id: unknown;
  descricao: unknown;
  quantidade?: unknown;
  unidade?: unknown;
  valor_estimado?: unknown;
  destino?: unknown;
  createdBy?: string | null;
}): Promise<DoacaoRow> {
  const data = parseOptionalDate(input.data, "Data");
  if (!data) throw new Error("Data é obrigatória.");
  const tipo = parseDoacaoTipo(input.tipo);
  const doadorId = toPositiveInt(input.doador_cdpes_id, "Doador");
  const descricao = trunc(String(input.descricao ?? ""), 300);
  if (!descricao) throw new Error("Descrição é obrigatória.");
  let quantidade: string | null = null;
  if (input.quantidade != null && String(input.quantidade).trim() !== "") {
    quantidade = parseRequiredMoney(input.quantidade, "Quantidade");
  }
  const unidade = trunc(
    input.unidade == null ? null : String(input.unidade),
    40,
  );
  const valorEstimado = parseOptionalMoney(input.valor_estimado, "Valor estimado");
  let destino = trunc(
    input.destino == null ? null : String(input.destino),
    200,
  );
  if (!destino) destino = "Obra do prédio";
  const by = trunc(input.createdBy, 80);

  await assertDoador(doadorId);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Doação");
    const rows = await sql<{ id: number }>(
      `update casarotaria.doacao
       set data = $2::date, tipo = $3, doador_cdpes_id = $4, descricao = $5,
           quantidade = $6::numeric, unidade = $7, valor_estimado = $8::numeric,
           destino = $9, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [
        id,
        data,
        tipo,
        doadorId,
        descricao,
        quantidade,
        unidade,
        valorEstimado,
        destino,
      ],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Doação não encontrada.");
    return (await fetchById(id))!;
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.doacao
       (data, tipo, doador_cdpes_id, descricao, quantidade, unidade,
        valor_estimado, destino, created_by)
     values ($1::date, $2, $3, $4, $5::numeric, $6, $7::numeric, $8, $9)
     returning id`,
    [
      data,
      tipo,
      doadorId,
      descricao,
      quantidade,
      unidade,
      valorEstimado,
      destino,
      by,
    ],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteDoacao(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Doação");
  const rows = await sql<{ id: number }>(
    `update casarotaria.doacao
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

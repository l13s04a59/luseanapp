import {
  parseOptionalDate,
  parseProdutoCategoria,
  parseRequiredMoney,
  toPositiveInt,
  type ProdutoCategoria,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type EntradaProdutoRow = {
  id: number;
  data: string;
  produto: string;
  categoria: ProdutoCategoria;
  quantidade: string;
  unidade: string;
  fornecedor_cdpes_id: number | null;
  destino: string;
  notas: string | null;
  fornecedor_nome: string | null;
};

const SELECT = `
  e.id, e.data::text as data, e.produto, e.categoria,
  e.quantidade::text as quantidade, e.unidade,
  e.fornecedor_cdpes_id, e.destino, e.notas,
  p.nome as fornecedor_nome
`;

const FROM = `
  from casarotaria.entrada_produto e
  left join public.cdpes p on p.id = e.fornecedor_cdpes_id
`;

async function assertFornecedor(cdpesId: number | null): Promise<void> {
  if (cdpesId == null) return;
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
      "Fornecedor deve estar cadastrado em Pessoas (casarotaria).",
    );
  }
}

async function fetchById(id: number): Promise<EntradaProdutoRow | null> {
  const rows = await sql<EntradaProdutoRow>(
    `select ${SELECT} ${FROM}
     where e.id = $1 and e.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listEntradasProduto(
  limit = 100,
): Promise<EntradaProdutoRow[]> {
  return sql<EntradaProdutoRow>(
    `select ${SELECT} ${FROM}
     where e.is_deleted = 'f'
     order by e.data desc, e.id desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function countEntradasProduto(): Promise<number> {
  const rows = await sql<{ n: string | number }>(
    `select count(*)::int as n
     from casarotaria.entrada_produto
     where is_deleted = 'f'`,
  );
  return Number(rows[0]?.n ?? 0);
}

/** Key: id, or softseek by produto. */
export async function lookupEntradaProduto(input: {
  by: "id" | "produto";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: EntradaProdutoRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe o id ou o nome do produto.");

  if (input.by === "id") {
    const id = toPositiveInt(q, "Entrada de produto");
    const row = await fetchById(id);
    if (row) return { found: true, modo: "alteracao", matches: [row] };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<EntradaProdutoRow>(
    `select ${SELECT} ${FROM}
     where e.is_deleted = 'f' and e.produto ilike $1 escape '\\'
     order by e.data desc, e.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveEntradaProduto(input: {
  id?: unknown;
  data: unknown;
  produto: unknown;
  categoria: unknown;
  quantidade: unknown;
  unidade: unknown;
  fornecedor_cdpes_id?: unknown;
  destino: unknown;
  notas?: unknown;
  createdBy?: string | null;
}): Promise<EntradaProdutoRow> {
  const data = parseOptionalDate(input.data, "Data");
  if (!data) throw new Error("Data é obrigatória.");
  const produto = trunc(String(input.produto ?? ""), 200);
  if (!produto) throw new Error("Produto é obrigatório.");
  const categoria = parseProdutoCategoria(input.categoria);
  const quantidade = parseRequiredMoney(input.quantidade, "Quantidade");
  const unidade = trunc(String(input.unidade ?? ""), 40);
  if (!unidade) throw new Error("Unidade é obrigatória.");
  let fornecedorId: number | null = null;
  if (
    input.fornecedor_cdpes_id != null &&
    String(input.fornecedor_cdpes_id).trim() !== ""
  ) {
    fornecedorId = toPositiveInt(input.fornecedor_cdpes_id, "Fornecedor");
  }
  const destino = trunc(String(input.destino ?? ""), 200);
  if (!destino) throw new Error("Destino é obrigatório.");
  const notas = trunc(input.notas == null ? null : String(input.notas), 2000);
  const by = trunc(input.createdBy, 80);

  await assertFornecedor(fornecedorId);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Entrada de produto");
    const rows = await sql<{ id: number }>(
      `update casarotaria.entrada_produto
       set data = $2::date, produto = $3, categoria = $4,
           quantidade = $5::numeric, unidade = $6,
           fornecedor_cdpes_id = $7, destino = $8, notas = $9,
           updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [
        id,
        data,
        produto,
        categoria,
        quantidade,
        unidade,
        fornecedorId,
        destino,
        notas,
      ],
    );
    if (!rows[0]) {
      throw new PortalHttpError(404, "Entrada de produto não encontrada.");
    }
    return (await fetchById(id))!;
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.entrada_produto
       (data, produto, categoria, quantidade, unidade,
        fornecedor_cdpes_id, destino, notas, created_by)
     values ($1::date, $2, $3, $4::numeric, $5, $6, $7, $8, $9)
     returning id`,
    [
      data,
      produto,
      categoria,
      quantidade,
      unidade,
      fornecedorId,
      destino,
      notas,
      by,
    ],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteEntradaProduto(
  idRaw: unknown,
): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Entrada de produto");
  const rows = await sql<{ id: number }>(
    `update casarotaria.entrada_produto
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

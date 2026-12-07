import { sql } from "./db";

export type SorteioPremioInput = {
  ordempr: unknown;
  premio: unknown;
  grupo1: unknown;
  grupo2: unknown;
  grupo3: unknown;
  grupo4: unknown;
  grupo5: unknown;
};

export type SorteioRow = {
  id: number;
  data: string;
  concurso: number;
  ordempr: number;
  premio: number;
  grupo1: number;
  grupo2: number;
  grupo3: number;
  grupo4: number;
  grupo5: number;
};

function toNonNegInt(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

function toPositiveInt(value: unknown, label: string): number {
  const n = toNonNegInt(value, label);
  if (n <= 0) throw new Error(`${label} inválido.`);
  return n;
}

function toOrdempr(value: unknown): number {
  const n = toPositiveInt(value, "ORDEMPR");
  if (n < 1 || n > 5) throw new Error("ORDEMPR deve ser de 1 a 5.");
  return n;
}

function parseDate(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("DATA inválida (use YYYY-MM-DD).");
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error("DATA inválida.");
  return value;
}

function normalizePremio(p: SorteioPremioInput) {
  return {
    ordempr: toOrdempr(p.ordempr),
    premio: toNonNegInt(p.premio, "PREMIO"),
    grupo1: toNonNegInt(p.grupo1, "GRUPO1"),
    grupo2: toNonNegInt(p.grupo2, "GRUPO2"),
    grupo3: toNonNegInt(p.grupo3, "GRUPO3"),
    grupo4: toNonNegInt(p.grupo4, "GRUPO4"),
    grupo5: toNonNegInt(p.grupo5, "GRUPO5"),
  };
}

export async function lookupSorteioConcurso(
  concursoRaw: unknown,
): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao";
  concurso: number;
  data?: string;
  premios?: SorteioRow[];
}> {
  const concurso = toPositiveInt(concursoRaw, "CONCURSO");
  const rows = await sql<SorteioRow>(
    `select id, data::text as data, concurso, ordempr, premio,
            grupo1, grupo2, grupo3, grupo4, grupo5
     from lusefin.sorteio
     where concurso = $1 and is_deleted = 'f'
     order by ordempr`,
    [concurso],
  );
  if (rows.length === 0) {
    return { found: false, modo: "inclusao", concurso };
  }
  return {
    found: true,
    modo: "alteracao",
    concurso,
    data: rows[0]?.data,
    premios: rows,
  };
}

/**
 * Upsert all 5 prize rows for a concurso (ordempr 1..5).
 * Soft-deletes any existing active rows for that concurso first, then inserts.
 */
export async function saveSorteioConcurso(input: {
  data: unknown;
  concurso: unknown;
  premios: SorteioPremioInput[];
  createdBy?: string | null;
}): Promise<SorteioRow[]> {
  const data = parseDate(input.data);
  const concurso = toPositiveInt(input.concurso, "CONCURSO");
  if (!Array.isArray(input.premios) || input.premios.length !== 5) {
    throw new Error("Informe exatamente 5 prêmios (ORDEMPR 1 a 5).");
  }

  const premios = input.premios.map(normalizePremio);
  const orders = new Set(premios.map((p) => p.ordempr));
  if (orders.size !== 5) {
    throw new Error("ORDEMPR deve cobrir 1 a 5 sem repetir.");
  }
  for (let i = 1; i <= 5; i++) {
    if (!orders.has(i)) throw new Error(`Falta ORDEMPR ${i}.`);
  }

  await sql(
    `update lusefin.sorteio
     set is_deleted = 't'
     where concurso = $1 and is_deleted = 'f'`,
    [concurso],
  );

  const out: SorteioRow[] = [];
  for (const p of premios.sort((a, b) => a.ordempr - b.ordempr)) {
    const rows = await sql<SorteioRow>(
      `insert into lusefin.sorteio
         (data, concurso, ordempr, premio, grupo1, grupo2, grupo3, grupo4, grupo5, created_by, is_deleted)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'f')
       returning id, data::text as data, concurso, ordempr, premio,
                 grupo1, grupo2, grupo3, grupo4, grupo5`,
      [
        data,
        concurso,
        p.ordempr,
        p.premio,
        p.grupo1,
        p.grupo2,
        p.grupo3,
        p.grupo4,
        p.grupo5,
        input.createdBy ?? null,
      ],
    );
    if (rows[0]) out.push(rows[0]);
  }
  return out;
}

export async function listSorteios(limit = 100): Promise<SorteioRow[]> {
  return sql<SorteioRow>(
    `select id, data::text as data, concurso, ordempr, premio,
            grupo1, grupo2, grupo3, grupo4, grupo5
     from lusefin.sorteio
     where is_deleted = 'f'
     order by data desc, concurso desc, ordempr
     limit $1`,
    [Math.min(Math.max(limit, 1), 500)],
  );
}

export async function softDeleteSorteioConcurso(concurso: number): Promise<number> {
  const c = toPositiveInt(concurso, "CONCURSO");
  const rows = await sql<{ id: number }>(
    `update lusefin.sorteio
     set is_deleted = 't'
     where concurso = $1 and is_deleted = 'f'
     returning id`,
    [c],
  );
  return rows.length;
}

/** Últimos 4 dígitos do número do prêmio (premio % 10000). */
export function ultimos4(premio: number): number {
  if (!Number.isFinite(premio) || !Number.isInteger(premio)) {
    throw new Error("PREMIO inválido.");
  }
  return ((premio % 10000) + 10000) % 10000;
}

/** Distância entre os 4 últimos dígitos do prêmio e a cota do consorciado. */
export function distanciaPremioCota(premio: number, cota: number): number {
  return Math.abs(ultimos4(premio) - cota);
}

/** Título da listagem: RESULTADO DO SORTEIO DE COTAS PARA O DIA DD/MM/AAAA. */
export function formatTituloResultado(dataYYYYMMDD: string): string {
  const data = parseDate(dataYYYYMMDD);
  const [y, m, d] = data.split("-");
  return `RESULTADO DO SORTEIO DE COTAS PARA O DIA ${d}/${m}/${y}`;
}

export type ResultadoPremio = {
  ordempr: number;
  premio: number;
  ultimos4: number;
};

export type ResultadoLinha = {
  id: number;
  tipocad: "F" | "J";
  cdcad_id: number;
  nome: string;
  grupo: number;
  cota: number;
  /** Números sorteados (1º..5º), na ordem. */
  premios: number[];
  /** abs(ultimos4(premio_i) - cota) para i=1..5. */
  distancias: number[];
};

export type ResultadoSorteio = {
  titulo: string;
  data: string;
  concurso: number;
  premios: ResultadoPremio[];
  linhas: ResultadoLinha[];
};

/**
 * Consulta resultado: prêmios do concurso em lusefin.sorteio + todas as cotas ativas,
 * com distância abs(ultimos4(premio) - cota) por prêmio.
 * A data informa só o título da listagem; a origem dos prêmios é o concurso.
 */
export async function listResultadoSorteio(input: {
  data: unknown;
  concurso: unknown;
}): Promise<ResultadoSorteio> {
  const data = parseDate(input.data);
  const concurso = toPositiveInt(input.concurso, "CONCURSO");
  const titulo = formatTituloResultado(data);

  const premiosRows = await sql<SorteioRow>(
    `select id, data::text as data, concurso, ordempr, premio,
            grupo1, grupo2, grupo3, grupo4, grupo5
     from lusefin.sorteio
     where concurso = $1 and is_deleted = 'f'
     order by ordempr`,
    [concurso],
  );

  if (premiosRows.length === 0) {
    throw new Error(`Concurso ${concurso} não encontrado.`);
  }
  if (premiosRows.length !== 5) {
    throw new Error(
      `Concurso ${concurso} incompleto: esperado 5 prêmios (ordempr 1..5), encontrado ${premiosRows.length}.`,
    );
  }
  for (let i = 1; i <= 5; i++) {
    if (premiosRows[i - 1]?.ordempr !== i) {
      throw new Error(`Concurso ${concurso} incompleto: falta ORDEMPR ${i}.`);
    }
  }

  const premios: ResultadoPremio[] = premiosRows.map((r) => ({
    ordempr: r.ordempr,
    premio: r.premio,
    ultimos4: ultimos4(r.premio),
  }));
  const premioNums = premios.map((p) => p.premio);

  type CotaNomeRow = {
    id: number;
    tipocad: "F" | "J";
    cdcad_id: number;
    grupo: number;
    cota: number;
    nome: string | null;
  };

  const cotas = await sql<CotaNomeRow>(
    `select
       t.id, t.tipocad, t.cdcad_id, t.grupo, t.cota,
       case
         when t.tipocad = 'F' then p.nome
         else coalesce(e.nome_fantasia, e.razao_social)
       end as nome
     from lusefin.cotas t
     left join public.cdpes p
       on t.tipocad = 'F' and p.id = t.cdcad_id and p.owner_schema = 'lusefin'
     left join public.cdemp e
       on t.tipocad = 'J' and e.id = t.cdcad_id and e.owner_schema = 'lusefin'
     where t.is_deleted = 'f'
     order by
       lower(
         coalesce(
           case
             when t.tipocad = 'F' then p.nome
             else coalesce(e.nome_fantasia, e.razao_social)
           end,
           ''
         )
       ) asc,
       t.grupo asc,
       t.cota asc`,
  );

  const linhas: ResultadoLinha[] = cotas.map((c) => ({
    id: c.id,
    tipocad: c.tipocad,
    cdcad_id: c.cdcad_id,
    nome: (c.nome?.trim() || "(sem nome)"),
    grupo: c.grupo,
    cota: c.cota,
    premios: premioNums,
    distancias: premioNums.map((premio) => distanciaPremioCota(premio, c.cota)),
  }));

  return { titulo, data, concurso, premios, linhas };
}

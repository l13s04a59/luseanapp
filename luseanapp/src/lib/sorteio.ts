import { parseFlexibleDate } from "./br-date";
import { parsePositiveInt } from "./cota";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { trunc } from "./text";

export type SorteioRow = {
  id: number;
  data: string;
  concurso: number;
  numero_sorteado: number;
  created_at: string;
  created_by: string | null;
  is_deleted: "t" | "f";
};

function parseDate(value: unknown): string {
  const iso = parseFlexibleDate(value, "Data");
  if (!iso) throw new Error("Data é obrigatória.");
  return iso;
}

function parseNumeroSorteado(value: unknown): number {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\./g, "").replace(/\s/g, "");
  if (!/^\d+$/.test(digits)) {
    throw new Error("Número sorteado inválido.");
  }
  const n = Number(digits);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
    throw new Error("Número sorteado inválido.");
  }
  return n;
}

const SORTEIO_SELECT = `
  id, data::text as data, concurso, numero_sorteado,
  created_at::text as created_at, created_by, is_deleted
`;

export async function listSorteios(input?: {
  q?: unknown;
  includeDeleted?: unknown;
}): Promise<SorteioRow[]> {
  const includeDeleted =
    input?.includeDeleted === true ||
    input?.includeDeleted === "1" ||
    input?.includeDeleted === "t" ||
    input?.includeDeleted === "true";
  const q = String(input?.q ?? "").trim();
  const params: unknown[] = [];
  const where: string[] = [];
  if (!includeDeleted) where.push(`is_deleted = 'f'`);
  if (q) {
    const digits = q.replace(/\D/g, "");
    if (digits) {
      params.push(Number(digits));
      where.push(
        `(cast(concurso as text) like '%' || $1 || '%'
          or cast(numero_sorteado as text) like '%' || $1 || '%')`,
      );
    }
  }
  const sqlWhere = where.length ? `where ${where.join(" and ")}` : "";
  return sql<SorteioRow>(
    `select ${SORTEIO_SELECT}
     from lusefin.sorteio
     ${sqlWhere}
     order by data desc, concurso desc, id desc
     limit 500`,
    params,
  );
}

export async function lastSorteio(): Promise<SorteioRow | null> {
  const rows = await sql<SorteioRow>(
    `select ${SORTEIO_SELECT}
     from lusefin.sorteio
     where is_deleted = 'f'
     order by created_at desc, id desc
     limit 1`,
  );
  return rows[0] ?? null;
}

export async function getSorteioByConcurso(
  concursoRaw: unknown,
): Promise<SorteioRow | null> {
  const concurso = parsePositiveInt(concursoRaw, "Concurso");
  const rows = await sql<SorteioRow>(
    `select ${SORTEIO_SELECT}
     from lusefin.sorteio
     where concurso = $1 and is_deleted = 'f'
     limit 1`,
    [concurso],
  );
  return rows[0] ?? null;
}

export async function saveSorteio(input: {
  id?: unknown;
  data: unknown;
  concurso: unknown;
  numeroSorteado: unknown;
  createdBy?: string | null;
}): Promise<SorteioRow> {
  const data = parseDate(input.data);
  const concurso = parsePositiveInt(input.concurso, "Número do concurso");
  const numero = parseNumeroSorteado(input.numeroSorteado);
  const by = trunc(input.createdBy ?? null, 80);
  const idRaw = input.id;
  const id =
    idRaw === null || idRaw === undefined || String(idRaw).trim() === ""
      ? null
      : parsePositiveInt(idRaw, "Sorteio");

  const existing = await getSorteioByConcurso(concurso);
  if (existing && existing.id !== id) {
    throw new PortalHttpError(
      409,
      `Já existe um sorteio ativo para o concurso ${concurso}.`,
    );
  }

  try {
    if (id) {
      const current = await sql<SorteioRow>(
        `select ${SORTEIO_SELECT} from lusefin.sorteio where id = $1`,
        [id],
      );
      if (!current[0] || current[0].is_deleted === "t") {
        throw new PortalHttpError(404, "Sorteio não encontrado.");
      }
      await sql(
        `update lusefin.sorteio
         set data = $2, concurso = $3, numero_sorteado = $4,
             created_by = coalesce($5, created_by)
         where id = $1 and is_deleted = 'f'`,
        [id, data, concurso, numero, by],
      );
      const rows = await sql<SorteioRow>(
        `select ${SORTEIO_SELECT} from lusefin.sorteio where id = $1`,
        [id],
      );
      if (!rows[0]) throw new Error("Falha ao ler sorteio atualizado.");
      return rows[0];
    }

    const soft = await sql<{ id: number }>(
      `select id from lusefin.sorteio
       where concurso = $1 and is_deleted = 't'
       order by id desc
       limit 1`,
      [concurso],
    );
    if (soft[0]?.id) {
      await sql(
        `update lusefin.sorteio
         set is_deleted = 'f', data = $2, numero_sorteado = $3,
             created_by = coalesce($4, created_by)
         where id = $1`,
        [soft[0].id, data, numero, by],
      );
      const rows = await sql<SorteioRow>(
        `select ${SORTEIO_SELECT} from lusefin.sorteio where id = $1`,
        [soft[0].id],
      );
      if (!rows[0]) throw new Error("Falha ao reativar sorteio.");
      return rows[0];
    }

    const inserted = await sql<{ id: number }>(
      `insert into lusefin.sorteio
         (data, concurso, numero_sorteado, created_by, is_deleted)
       values ($1, $2, $3, $4, 'f')
       returning id`,
      [data, concurso, numero, by],
    );
    const newId = inserted[0]?.id;
    if (!newId) throw new Error("Falha ao gravar sorteio.");
    const rows = await sql<SorteioRow>(
      `select ${SORTEIO_SELECT} from lusefin.sorteio where id = $1`,
      [newId],
    );
    if (!rows[0]) throw new Error("Falha ao ler sorteio gravado.");
    return rows[0];
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (/sorteio_concurso_active_uidx/i.test(message)) {
      throw new PortalHttpError(
        409,
        `Já existe um sorteio ativo para o concurso ${concurso}.`,
      );
    }
    throw error;
  }
}

export async function softDeleteSorteio(idRaw: unknown): Promise<boolean> {
  const id = parsePositiveInt(idRaw, "Sorteio");
  const rows = await sql<{ id: number }>(
    `update lusefin.sorteio
     set is_deleted = 't'
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

/** Last 4 digits of the drawn number (numero % 10000). */
export function ultimos4(numero: number): number {
  if (!Number.isFinite(numero) || !Number.isInteger(numero) || numero < 0) {
    throw new Error("Número sorteado inválido.");
  }
  return numero % 10000;
}

/** Distance: abs(cota − last 4 digits of the stored drawn number). */
export function distanciaCota(numeroSorteado: number, cota: number): number {
  return Math.abs(ultimos4(numeroSorteado) - cota);
}

export type ResultadoLinha = {
  id: number;
  tipocad: "F" | "J";
  nome: string;
  grupo: number;
  cota: number;
  concurso: number;
  sorteado: number;
  distancia: number;
};

export type ResultadoSorteio = {
  concurso: number;
  numero_sorteado: number;
  ultimos4: number;
  data: string;
  linhas: ResultadoLinha[];
};

/**
 * Listing uses the stored numero_sorteado of the concurso.
 * Distance = abs(cota − last 4 digits of that stored number).
 */
export async function listResultadoSorteio(input: {
  concurso: unknown;
}): Promise<ResultadoSorteio> {
  const stored = await getSorteioByConcurso(input.concurso);
  if (!stored) {
    throw new Error(
      `Concurso ${String(input.concurso ?? "").trim()} não encontrado.`,
    );
  }

  type CotaNomeRow = {
    id: number;
    tipocad: "F" | "J";
    grupo: number;
    cota: number;
    nome: string | null;
  };

  const cotas = await sql<CotaNomeRow>(
    `select
       t.id, t.tipocad, t.grupo, t.cota,
       case
         when t.tipocad = 'F' then p.nome
         else coalesce(nullif(e.razao_social, ''), e.nome_fantasia)
       end as nome
     from lusefin.cotas t
     left join public.cdpes p
       on t.tipocad = 'F' and p.id = t.cdcad_id and p.owner_schema = 'lusefin'
     left join public.cdemp e
       on t.tipocad = 'J' and e.id = t.cdcad_id and e.owner_schema = 'lusefin'
     where t.is_deleted = 'f'`,
  );

  const linhas: ResultadoLinha[] = cotas
    .map((c) => ({
      id: c.id,
      tipocad: c.tipocad,
      nome: c.nome?.trim() || "(sem nome)",
      grupo: c.grupo,
      cota: c.cota,
      concurso: stored.concurso,
      sorteado: stored.numero_sorteado,
      distancia: distanciaCota(stored.numero_sorteado, c.cota),
    }))
    .sort((a, b) => a.distancia - b.distancia || a.cota - b.cota);

  return {
    concurso: stored.concurso,
    numero_sorteado: stored.numero_sorteado,
    ultimos4: ultimos4(stored.numero_sorteado),
    data: stored.data,
    linhas,
  };
}

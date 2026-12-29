import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { trunc } from "./text";

export type Tipocad = "F" | "J";

export type CotaRow = {
  id: number;
  cdcad_id: number;
  tipocad: Tipocad;
  grupo: number;
  cota: number;
  renda: string;
  parcela: string;
  credito: string;
  created_at: string;
  created_by: string | null;
  is_deleted: "t" | "f";
  /** Pessoa: nome · Empresa: razão social (fallback nome fantasia). */
  nome: string | null;
};

const COTA_SELECT = `
  t.id, t.cdcad_id, t.tipocad, t.grupo, t.cota,
  t.renda::text as renda, t.parcela::text as parcela, t.credito::text as credito,
  t.created_at::text as created_at, t.created_by, t.is_deleted,
  case
    when t.tipocad = 'F' then p.nome
    else coalesce(nullif(e.razao_social, ''), e.nome_fantasia)
  end as nome
`;

const COTA_FROM = `
  from lusefin.cotas t
  left join public.cdpes p on t.tipocad = 'F' and p.id = t.cdcad_id and p.owner_schema = 'lusefin'
  left join public.cdemp e on t.tipocad = 'J' and e.id = t.cdcad_id and e.owner_schema = 'lusefin'
`;

async function assertLusefinCadastro(
  tipocad: Tipocad,
  cdcadId: number,
): Promise<void> {
  const table = tipocad === "F" ? "public.cdpes" : "public.cdemp";
  const rows = await sql<{ id: number }>(
    `select id from ${table}
     where id = $1 and owner_schema = 'lusefin' and is_deleted = 'f'
     limit 1`,
    [cdcadId],
  );
  if (!rows[0]) {
    throw new PortalHttpError(
      403,
      "Cadastro não encontrado ou sem permissão em LUSEAN FINANÇAS.",
    );
  }
}

export function parseTipocad(value: unknown): Tipocad {
  const v = String(value ?? "").trim().toUpperCase();
  if (v === "F" || v === "J") return v;
  throw new Error("Tipo de cadastro inválido (use Física ou Jurídica).");
}

/** Accepts 12136 or 12.136 (Brazilian thousands). */
export function parsePositiveInt(value: unknown, label: string): number {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\./g, "").replace(/\s/g, "");
  if (!/^\d+$/.test(digits)) {
    throw new Error(`${label} inválido.`);
  }
  const n = Number(digits);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

/**
 * Required money field. Accepts "1234.5", "1.234,50", "1234,5".
 * Rejects empty, negatives and more than 2 decimals; max numeric(12,2).
 */
export function parseMoneyRequired(value: unknown, label: string): string {
  if (value === null || value === undefined) {
    throw new Error(`${label} é obrigatório.`);
  }
  let s = String(value).trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (s === "") throw new Error(`${label} é obrigatório.`);
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error(`${label} inválido (use valor com até 2 casas decimais).`);
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n >= 1e10) {
    throw new Error(`${label} fora do limite permitido.`);
  }
  return n.toFixed(2);
}

async function fetchCotaRow(id: number): Promise<CotaRow | null> {
  const rows = await sql<CotaRow>(
    `select ${COTA_SELECT} ${COTA_FROM} where t.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

async function findActiveByGrupoCota(
  grupo: number,
  cota: number,
): Promise<CotaRow | null> {
  const rows = await sql<CotaRow>(
    `select ${COTA_SELECT} ${COTA_FROM}
     where t.grupo = $1 and t.cota = $2 and t.is_deleted = 'f'
     limit 1`,
    [grupo, cota],
  );
  return rows[0] ?? null;
}

function conflictMessage(row: CotaRow): string {
  const quem = row.nome?.trim() || "outro cotista";
  return `Grupo ${row.grupo} / cota ${row.cota} já pertence a ${quem}.`;
}

export async function listCotas(input?: {
  q?: unknown;
  includeDeleted?: unknown;
}): Promise<CotaRow[]> {
  const includeDeleted =
    input?.includeDeleted === true ||
    input?.includeDeleted === "1" ||
    input?.includeDeleted === "t" ||
    input?.includeDeleted === "true";
  const q = String(input?.q ?? "").trim();
  const params: unknown[] = [];
  const where: string[] = [];
  if (!includeDeleted) where.push(`t.is_deleted = 'f'`);
  if (q) {
    const digits = q.replace(/\D/g, "");
    params.push(`%${q.replace(/[%_\\]/g, "\\$&")}%`);
    const nomeIdx = params.length;
    if (digits) {
      params.push(Number(digits));
      const nIdx = params.length;
      where.push(
        `(cast(t.grupo as text) like '%' || $${nIdx} || '%'
          or cast(t.cota as text) like '%' || $${nIdx} || '%'
          or coalesce(p.nome, '') ilike $${nomeIdx} escape '\\'
          or coalesce(e.razao_social, '') ilike $${nomeIdx} escape '\\'
          or coalesce(e.nome_fantasia, '') ilike $${nomeIdx} escape '\\')`,
      );
    } else {
      where.push(
        `(coalesce(p.nome, '') ilike $${nomeIdx} escape '\\'
          or coalesce(e.razao_social, '') ilike $${nomeIdx} escape '\\'
          or coalesce(e.nome_fantasia, '') ilike $${nomeIdx} escape '\\')`,
      );
    }
  }
  const sqlWhere = where.length ? `where ${where.join(" and ")}` : "";
  return sql<CotaRow>(
    `select ${COTA_SELECT} ${COTA_FROM}
     ${sqlWhere}
     order by t.id desc
     limit 500`,
    params,
  );
}

export async function saveCota(input: {
  id?: unknown;
  tipocad: unknown;
  cdcadId: unknown;
  grupo: unknown;
  cota: unknown;
  renda: unknown;
  parcela: unknown;
  credito: unknown;
  createdBy?: string | null;
}): Promise<CotaRow> {
  const tipocad = parseTipocad(input.tipocad);
  const cdcadId = parsePositiveInt(input.cdcadId, "Cadastro");
  const grupo = parsePositiveInt(input.grupo, "Grupo");
  const cota = parsePositiveInt(input.cota, "Cota");
  const renda = parseMoneyRequired(input.renda, "Renda");
  const parcela = parseMoneyRequired(input.parcela, "Parcela");
  const credito = parseMoneyRequired(input.credito, "Crédito");
  const by = trunc(input.createdBy ?? null, 80);
  await assertLusefinCadastro(tipocad, cdcadId);

  const idRaw = input.id;
  const id =
    idRaw === null || idRaw === undefined || String(idRaw).trim() === ""
      ? null
      : parsePositiveInt(idRaw, "Cotista");

  const active = await findActiveByGrupoCota(grupo, cota);
  if (active && active.id !== id) {
    throw new PortalHttpError(409, conflictMessage(active));
  }

  try {
    if (id) {
      const current = await fetchCotaRow(id);
      if (!current || current.is_deleted === "t") {
        throw new PortalHttpError(404, "Cotista não encontrado.");
      }
      await sql(
        `update lusefin.cotas
         set cdcad_id = $2, tipocad = $3, grupo = $4, cota = $5,
             renda = $6, parcela = $7, credito = $8,
             created_by = coalesce($9, created_by)
         where id = $1 and is_deleted = 'f'`,
        [id, cdcadId, tipocad, grupo, cota, renda, parcela, credito, by],
      );
      const row = await fetchCotaRow(id);
      if (!row) throw new Error("Falha ao ler cotista atualizado.");
      return row;
    }

    const soft = await sql<{ id: number }>(
      `select id from lusefin.cotas
       where tipocad = $1 and cdcad_id = $2 and grupo = $3 and cota = $4
         and is_deleted = 't'
       order by id desc
       limit 1`,
      [tipocad, cdcadId, grupo, cota],
    );
    if (soft[0]?.id) {
      await sql(
        `update lusefin.cotas
         set is_deleted = 'f', renda = $2, parcela = $3, credito = $4,
             created_by = coalesce($5, created_by)
         where id = $1`,
        [soft[0].id, renda, parcela, credito, by],
      );
      const row = await fetchCotaRow(soft[0].id);
      if (!row) throw new Error("Falha ao reativar cotista.");
      return row;
    }

    const inserted = await sql<{ id: number }>(
      `insert into lusefin.cotas
         (cdcad_id, tipocad, grupo, cota, renda, parcela, credito, created_by, is_deleted)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'f')
       returning id`,
      [cdcadId, tipocad, grupo, cota, renda, parcela, credito, by],
    );
    const newId = inserted[0]?.id;
    if (!newId) throw new Error("Falha ao gravar cotista.");
    const row = await fetchCotaRow(newId);
    if (!row) throw new Error("Falha ao ler cotista gravado.");
    return row;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cotas_grupo_cota_active_uidx/i.test(message)) {
      throw new PortalHttpError(
        409,
        `Grupo ${grupo} / cota ${cota} já cadastrados.`,
      );
    }
    throw error;
  }
}

export async function inativarCota(idRaw: unknown): Promise<boolean> {
  const id = parsePositiveInt(idRaw, "Cotista");
  const rows = await sql<{ id: number }>(
    `update lusefin.cotas
     set is_deleted = 't'
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

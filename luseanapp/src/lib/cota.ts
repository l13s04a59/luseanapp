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
  renda: string | null;
  parcela: string | null;
  credito: string | null;
  pep: "S" | "N";
  /** Pessoa: nome · Empresa: coalesce(nome_fantasia, razao_social). */
  nome: string | null;
  /** Pessoa: CPF · Empresa: CNPJ (digits). */
  documento: string | null;
};

export type CotaConflict = {
  cotaId: number;
  tipocad: Tipocad;
  cdcad_id: number;
  nome: string | null;
};

const COTA_SELECT = `
  t.id, t.cdcad_id, t.tipocad, t.grupo, t.cota,
  t.renda::text as renda, t.parcela::text as parcela, t.credito::text as credito,
  t.pep,
  case when t.tipocad = 'F' then p.nome else coalesce(e.nome_fantasia, e.razao_social) end as nome,
  case when t.tipocad = 'F' then p.cpf else e.cnpj end as documento
`;

const COTA_FROM = `
  from lusefin.cotas t
  left join public.cdpes p on t.tipocad = 'F' and p.id = t.cdcad_id and p.owner_schema = 'lusefin'
  left join public.cdemp e on t.tipocad = 'J' and e.id = t.cdcad_id and e.owner_schema = 'lusefin'
`;

/** Ensure the referenced public.cdpes/cdemp record belongs to lusefin before reading/mutating cotas. */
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
  throw new Error("Tipo de cadastro inválido (use F ou J).");
}

function toPositiveInt(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

/**
 * Optional money field: "", null → null; accepts "1234.5", "1.234,50", "1234,5".
 * Rejects negatives and more than 2 decimals; max numeric(12,2).
 */
export function parseMoney(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  let s = String(value).trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (s === "") return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error(`${label} inválido (use valor positivo com até 2 casas decimais).`);
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n >= 1e10) {
    throw new Error(`${label} fora do limite permitido.`);
  }
  return n.toFixed(2);
}

function parsePep(value: unknown): "S" | "N" {
  const v = String(value ?? "N").trim().toUpperCase();
  if (v === "" || v === "N") return "N";
  if (v === "S") return "S";
  throw new Error("PEP deve ser S ou N.");
}

type CotaKey = { tipocad: Tipocad; cdcadId: number; grupo: number; cota: number };

function parseKey(input: {
  tipocad: unknown;
  cdcadId: unknown;
  grupo: unknown;
  cota: unknown;
}): CotaKey {
  return {
    tipocad: parseTipocad(input.tipocad),
    cdcadId: toPositiveInt(input.cdcadId, "Cadastro"),
    grupo: toPositiveInt(input.grupo, "Grupo"),
    cota: toPositiveInt(input.cota, "Cota"),
  };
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

function conflictOf(row: CotaRow): CotaConflict {
  return {
    cotaId: row.id,
    tipocad: row.tipocad,
    cdcad_id: row.cdcad_id,
    nome: row.nome,
  };
}

function conflictMessage(row: CotaRow): string {
  const quem = row.nome?.trim() || `${row.tipocad} #${row.cdcad_id}`;
  return `Grupo ${row.grupo} / cota ${row.cota} já pertence a ${quem}.`;
}

/**
 * Key lookup: tipocad + cdcad_id + grupo + cota.
 * - same titular → alteração (filled)
 * - free → inclusão (empty)
 * - another titular holds it (grupo+cota unique among active) → conflict
 */
export async function lookupCota(input: {
  tipocad: unknown;
  cdcadId: unknown;
  grupo: unknown;
  cota: unknown;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "conflito";
  record?: CotaRow;
  conflict?: CotaConflict;
  message?: string;
}> {
  const key = parseKey(input);
  await assertLusefinCadastro(key.tipocad, key.cdcadId);
  const active = await findActiveByGrupoCota(key.grupo, key.cota);
  if (!active) return { found: false, modo: "inclusao" };
  if (active.tipocad === key.tipocad && active.cdcad_id === key.cdcadId) {
    return { found: true, modo: "alteracao", record: active };
  }
  return {
    found: true,
    modo: "conflito",
    conflict: conflictOf(active),
    message: conflictMessage(active),
  };
}

/** Active cotas of one titular (for the key step). */
export async function listCotasByCadastro(
  tipocadRaw: unknown,
  cdcadIdRaw: unknown,
): Promise<CotaRow[]> {
  const tipocad = parseTipocad(tipocadRaw);
  const cdcadId = toPositiveInt(cdcadIdRaw, "Cadastro");
  await assertLusefinCadastro(tipocad, cdcadId);
  return sql<CotaRow>(
    `select ${COTA_SELECT} ${COTA_FROM}
     where t.tipocad = $1 and t.cdcad_id = $2 and t.is_deleted = 'f'
     order by t.grupo, t.cota
     limit 200`,
    [tipocad, cdcadId],
  );
}

/**
 * Save by key (tipocad, cdcad_id, grupo, cota).
 * Active same-key → update; soft-deleted same-key → reactivate; else insert.
 * Active (grupo, cota) held by another titular → error.
 */
export async function saveCota(input: {
  tipocad: unknown;
  cdcadId: unknown;
  grupo: unknown;
  cota: unknown;
  renda?: unknown;
  parcela?: unknown;
  credito?: unknown;
  pep?: unknown;
  createdBy?: string | null;
}): Promise<CotaRow> {
  const key = parseKey(input);
  await assertLusefinCadastro(key.tipocad, key.cdcadId);
  const renda = parseMoney(input.renda, "Renda");
  const parcela = parseMoney(input.parcela, "Parcela");
  const credito = parseMoney(input.credito, "Crédito");
  const pep = parsePep(input.pep);
  const by = trunc(input.createdBy ?? null, 80);

  const active = await findActiveByGrupoCota(key.grupo, key.cota);
  if (active && !(active.tipocad === key.tipocad && active.cdcad_id === key.cdcadId)) {
    throw new PortalHttpError(409, conflictMessage(active));
  }

  try {
    if (active) {
      await sql(
        `update lusefin.cotas
         set renda = $2, parcela = $3, credito = $4, pep = $5,
             created_by = coalesce($6, created_by)
         where id = $1`,
        [active.id, renda, parcela, credito, pep, by],
      );
      const row = await fetchCotaRow(active.id);
      if (!row) throw new Error("Falha ao ler cota atualizada.");
      return row;
    }

    const soft = await sql<{ id: number }>(
      `select id from lusefin.cotas
       where tipocad = $1 and cdcad_id = $2 and grupo = $3 and cota = $4
         and is_deleted = 't'
       order by id desc
       limit 1`,
      [key.tipocad, key.cdcadId, key.grupo, key.cota],
    );
    if (soft[0]?.id) {
      await sql(
        `update lusefin.cotas
         set is_deleted = 'f', renda = $2, parcela = $3, credito = $4, pep = $5,
             created_by = coalesce($6, created_by)
         where id = $1`,
        [soft[0].id, renda, parcela, credito, pep, by],
      );
      const row = await fetchCotaRow(soft[0].id);
      if (!row) throw new Error("Falha ao reativar cota.");
      return row;
    }

    const inserted = await sql<{ id: number }>(
      `insert into lusefin.cotas
         (cdcad_id, tipocad, grupo, cota, renda, parcela, credito, pep, created_by, is_deleted)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'f')
       returning id`,
      [key.cdcadId, key.tipocad, key.grupo, key.cota, renda, parcela, credito, pep, by],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error("Falha ao gravar cota.");
    const row = await fetchCotaRow(id);
    if (!row) throw new Error("Falha ao ler cota gravada.");
    return row;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cotas_grupo_cota_active_uidx/i.test(message)) {
      throw new PortalHttpError(
        409,
        `Grupo ${key.grupo} / cota ${key.cota} já cadastrados para outro titular.`,
      );
    }
    throw error;
  }
}

/** Inativar = exclusão lógica (is_deleted = 't') da cota; public.cdpes/cdemp permanecem. */
export async function inativarCota(input: {
  tipocad: unknown;
  cdcadId: unknown;
  grupo: unknown;
  cota: unknown;
}): Promise<boolean> {
  const key = parseKey(input);
  await assertLusefinCadastro(key.tipocad, key.cdcadId);
  const rows = await sql<{ id: number }>(
    `update lusefin.cotas
     set is_deleted = 't'
     where tipocad = $1 and cdcad_id = $2 and grupo = $3 and cota = $4
       and is_deleted = 'f'
     returning id`,
    [key.tipocad, key.cdcadId, key.grupo, key.cota],
  );
  return Boolean(rows[0]);
}

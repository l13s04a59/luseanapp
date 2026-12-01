import { sql } from "./db";
import { upsertCdpesAndLink, type CdpesInput } from "./pessoa";

export type CotaRow = {
  id: number;
  cdpes_id: number;
  grupo: number;
  cota: number;
  cpf: string | null;
  nome: string | null;
  celular: string | null;
  email: string | null;
};

function toPositiveInt(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

async function fetchCotaRow(id: number): Promise<CotaRow | null> {
  const rows = await sql<CotaRow>(
    `select t.id, t.cdpes_id, t.grupo, t.cota, c.cpf, c.nome, c.celular, c.email
     from lusefin.cota t
     join public.cdpes c on c.id = t.cdpes_id
     where t.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function lookupCota(
  grupoRaw: unknown,
  cotaRaw: unknown,
): Promise<{ found: boolean; modo: "inclusao" | "alteracao"; record?: CotaRow }> {
  const grupo = toPositiveInt(grupoRaw, "Grupo");
  const cota = toPositiveInt(cotaRaw, "Cota");
  const rows = await sql<CotaRow>(
    `select t.id, t.cdpes_id, t.grupo, t.cota, c.cpf, c.nome, c.celular, c.email
     from lusefin.cota t
     join public.cdpes c on c.id = t.cdpes_id
     where t.grupo = $1 and t.cota = $2 and t.is_deleted = 'f' and c.is_deleted = 'f'
     limit 1`,
    [grupo, cota],
  );
  if (rows[0]) {
    return { found: true, modo: "alteracao", record: rows[0] };
  }
  return { found: false, modo: "inclusao" };
}

/**
 * Save cota by natural key (grupo, cota). Key immutable in alteração.
 * Soft-deleted same key is reactivated on inclusão.
 */
export async function saveCota(input: {
  grupo: unknown;
  cota: unknown;
  person: CdpesInput;
  createdBy?: string | null;
}): Promise<CotaRow> {
  const grupo = toPositiveInt(input.grupo, "Grupo");
  const cotaNum = toPositiveInt(input.cota, "Cota");

  const { cdpesId } = await upsertCdpesAndLink(
    "lusefin",
    input.person,
    input.createdBy,
  );

  const active = await sql<{ id: number }>(
    `select id from lusefin.cota
     where grupo = $1 and cota = $2 and is_deleted = 'f'
     limit 1`,
    [grupo, cotaNum],
  );

  if (active[0]?.id) {
    await sql(
      `update lusefin.cota
       set cdpes_id = $2, created_by = coalesce($3, created_by)
       where id = $1`,
      [active[0].id, cdpesId, input.createdBy ?? null],
    );
    const row = await fetchCotaRow(active[0].id);
    if (!row) throw new Error("Falha ao ler cota atualizada.");
    return row;
  }

  const soft = await sql<{ id: number }>(
    `select id from lusefin.cota
     where grupo = $1 and cota = $2 and is_deleted = 't'
     order by id desc
     limit 1`,
    [grupo, cotaNum],
  );

  if (soft[0]?.id) {
    await sql(
      `update lusefin.cota
       set is_deleted = 'f', cdpes_id = $2, created_by = coalesce($3, created_by)
       where id = $1`,
      [soft[0].id, cdpesId, input.createdBy ?? null],
    );
    const row = await fetchCotaRow(soft[0].id);
    if (!row) throw new Error("Falha ao reativar cota.");
    return row;
  }

  try {
    const inserted = await sql<{ id: number }>(
      `insert into lusefin.cota (cdpes_id, grupo, cota, created_by, is_deleted)
       values ($1, $2, $3, $4, 'f')
       returning id`,
      [cdpesId, grupo, cotaNum, input.createdBy ?? null],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error("Falha ao gravar cota.");
    const row = await fetchCotaRow(id);
    if (!row) throw new Error("Falha ao ler cota gravada.");
    return row;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cota_grupo_cota_active_uidx|unique/i.test(message)) {
      throw new Error(`Grupo ${grupo} / cota ${cotaNum} já cadastrados.`);
    }
    throw error;
  }
}

/** @deprecated prefer saveCota */
export async function createCota(input: {
  grupo: unknown;
  cota: unknown;
  person: CdpesInput;
  createdBy?: string | null;
}): Promise<CotaRow> {
  return saveCota(input);
}

export async function listCotas(limit = 100): Promise<CotaRow[]> {
  return sql<CotaRow>(
    `select t.id, t.cdpes_id, t.grupo, t.cota, c.cpf, c.nome, c.celular, c.email
     from lusefin.cota t
     join public.cdpes c on c.id = t.cdpes_id
     where t.is_deleted = 'f' and c.is_deleted = 'f'
     order by t.grupo, t.cota
     limit $1`,
    [Math.min(Math.max(limit, 1), 500)],
  );
}

export async function softDeleteCota(id: number): Promise<boolean> {
  const rows = await sql<{ id: number }>(
    `update lusefin.cota
     set is_deleted = 't'
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

export async function softDeleteCotaByKey(
  grupoRaw: unknown,
  cotaRaw: unknown,
): Promise<boolean> {
  const grupo = toPositiveInt(grupoRaw, "Grupo");
  const cota = toPositiveInt(cotaRaw, "Cota");
  const rows = await sql<{ id: number }>(
    `update lusefin.cota
     set is_deleted = 't'
     where grupo = $1 and cota = $2 and is_deleted = 'f'
     returning id`,
    [grupo, cota],
  );
  return Boolean(rows[0]);
}

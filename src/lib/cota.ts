import { sql } from "./db";
import { upsertCdpesAndLink, type CdpesInput } from "./pessoa";

export type CotaRow = {
  id: number;
  cdpes_id: number;
  grupo: number;
  cota: number;
  cpf: string | null;
  nome: string | null;
};

function toPositiveInt(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new Error(`${label} inválido.`);
  }
  return n;
}

/** Ensure pessoa link exists, then insert active cota (grupo, cota unique). */
export async function createCota(input: {
  grupo: unknown;
  cota: unknown;
  person: CdpesInput;
  createdBy?: string | null;
}): Promise<CotaRow> {
  const grupo = toPositiveInt(input.grupo, "Grupo");
  const cota = toPositiveInt(input.cota, "Cota");

  const { cdpesId } = await upsertCdpesAndLink(
    "lusefin",
    input.person,
    input.createdBy,
  );

  try {
    const inserted = await sql<{ id: number }>(
      `insert into lusefin.cota (cdpes_id, grupo, cota, created_by, is_deleted)
       values ($1, $2, $3, $4, 'f')
       returning id`,
      [cdpesId, grupo, cota, input.createdBy ?? null],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error("Falha ao gravar cota.");
    const rows = await sql<CotaRow>(
      `select t.id, t.cdpes_id, t.grupo, t.cota, c.cpf, c.nome
       from lusefin.cota t
       join public.cdpes c on c.id = t.cdpes_id
       where t.id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error("Falha ao ler cota gravada.");
    return row;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cota_grupo_cota_active_uidx|unique/i.test(message)) {
      throw new Error(`Grupo ${grupo} / cota ${cota} já cadastrados.`);
    }
    throw error;
  }
}

export async function listCotas(limit = 100): Promise<CotaRow[]> {
  return sql<CotaRow>(
    `select t.id, t.cdpes_id, t.grupo, t.cota, c.cpf, c.nome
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

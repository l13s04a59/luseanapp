import {
  parseFamiliarTipo,
  parseOptionalDate,
  parseSexoMF,
  toPositiveInt,
  type FamiliarTipo,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { trunc } from "./text";

export type FamiliarRow = {
  id: number;
  associado_id: number;
  tipo: FamiliarTipo;
  ordem: number;
  nome: string;
  sexo: "M" | "F" | null;
  dtnasc: string | null;
  socio_nome: string | null;
  socio_cpf: string | null;
  clube_nome: string | null;
};

const SELECT = `
  f.id, f.associado_id, f.tipo, f.ordem, f.nome, f.sexo,
  f.dtnasc::text as dtnasc,
  c.nome as socio_nome, c.cpf as socio_cpf,
  cl.nome as clube_nome
`;

const FROM = `
  from casarotaria.familiar f
  join casarotaria.associado a on a.id = f.associado_id
  join public.cdpes c on c.id = a.cdpes_id
  join casarotaria.clube cl on cl.id = a.clube_id
`;

async function assertAssociado(associadoId: number): Promise<void> {
  const rows = await sql<{ id: number }>(
    `select id from casarotaria.associado
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [associadoId],
  );
  if (!rows[0]) {
    throw new PortalHttpError(400, "Associado não encontrado.");
  }
}

async function fetchById(id: number): Promise<FamiliarRow | null> {
  const rows = await sql<FamiliarRow>(
    `select ${SELECT} ${FROM}
     where f.id = $1 and f.is_deleted = 'f' and a.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listFamiliares(input?: {
  associado_id?: unknown;
  limit?: number;
}): Promise<FamiliarRow[]> {
  const limit = Math.min(Math.max(input?.limit ?? 100, 1), 200);
  if (input?.associado_id != null && String(input.associado_id).trim() !== "") {
    const associadoId = toPositiveInt(input.associado_id, "Associado");
    return sql<FamiliarRow>(
      `select ${SELECT} ${FROM}
       where f.is_deleted = 'f' and a.is_deleted = 'f' and f.associado_id = $1
       order by f.tipo, f.ordem, f.id
       limit $2`,
      [associadoId, limit],
    );
  }
  return sql<FamiliarRow>(
    `select ${SELECT} ${FROM}
     where f.is_deleted = 'f' and a.is_deleted = 'f'
     order by c.nome, f.tipo, f.ordem, f.id
     limit $1`,
    [limit],
  );
}

export async function nextOrdem(
  associadoId: number,
  tipo: FamiliarTipo,
): Promise<number> {
  const rows = await sql<{ max: string | number | null }>(
    `select max(ordem) as max
     from casarotaria.familiar
     where associado_id = $1 and tipo = $2 and is_deleted = 'f'`,
    [associadoId, tipo],
  );
  const max = Number(rows[0]?.max ?? 0);
  const next = (Number.isFinite(max) ? max : 0) + 1;
  return Math.min(Math.max(next, 1), 99);
}

/** Key: associado_id + tipo + ordem. */
export async function lookupFamiliar(input: {
  associado_id: unknown;
  tipo: unknown;
  ordem?: unknown;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao";
  matches: FamiliarRow[];
  suggested_ordem?: number;
}> {
  const associadoId = toPositiveInt(input.associado_id, "Associado");
  const tipo = parseFamiliarTipo(input.tipo);
  await assertAssociado(associadoId);

  if (input.ordem != null && String(input.ordem).trim() !== "") {
    const ordem = toPositiveInt(input.ordem, "Ordem");
    if (ordem > 99) throw new Error("Ordem deve ser entre 1 e 99.");
    const rows = await sql<FamiliarRow>(
      `select ${SELECT} ${FROM}
       where f.is_deleted = 'f' and a.is_deleted = 'f'
         and f.associado_id = $1 and f.tipo = $2 and f.ordem = $3
       limit 1`,
      [associadoId, tipo, ordem],
    );
    if (rows[0]) return { found: true, modo: "alteracao", matches: rows };
    return {
      found: false,
      modo: "inclusao",
      matches: [],
      suggested_ordem: ordem,
    };
  }

  const suggested = await nextOrdem(associadoId, tipo);
  return {
    found: false,
    modo: "inclusao",
    matches: [],
    suggested_ordem: suggested,
  };
}

export async function saveFamiliar(input: {
  id?: unknown;
  associado_id: unknown;
  tipo: unknown;
  ordem: unknown;
  nome: unknown;
  sexo?: unknown;
  dtnasc?: unknown;
  createdBy?: string | null;
}): Promise<FamiliarRow> {
  const associadoId = toPositiveInt(input.associado_id, "Associado");
  const tipo = parseFamiliarTipo(input.tipo);
  const ordem = toPositiveInt(input.ordem, "Ordem");
  if (ordem > 99) throw new Error("Ordem deve ser entre 1 e 99.");
  const nome = trunc(String(input.nome ?? ""), 150);
  if (!nome) throw new Error("Nome do familiar é obrigatório.");
  const sexo = parseSexoMF(input.sexo);
  const dtnasc = parseOptionalDate(input.dtnasc, "Data de nascimento");
  const by = trunc(input.createdBy, 80);

  await assertAssociado(associadoId);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Familiar");
    const rows = await sql<{ id: number }>(
      `update casarotaria.familiar
       set associado_id = $2, tipo = $3, ordem = $4, nome = $5,
           sexo = $6, dtnasc = $7::date, updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [id, associadoId, tipo, ordem, nome, sexo, dtnasc],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Familiar não encontrado.");
    return (await fetchById(id))!;
  }

  const clash = await sql<{ id: number }>(
    `select id from casarotaria.familiar
     where is_deleted = 'f' and associado_id = $1 and tipo = $2 and ordem = $3
     limit 1`,
    [associadoId, tipo, ordem],
  );
  if (clash[0]) {
    throw new PortalHttpError(
      409,
      "Já existe familiar com este tipo e ordem para o associado.",
    );
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.familiar
       (associado_id, tipo, ordem, nome, sexo, dtnasc, created_by)
     values ($1, $2, $3, $4, $5, $6::date, $7)
     returning id`,
    [associadoId, tipo, ordem, nome, sexo, dtnasc, by],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteFamiliar(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Familiar");
  const rows = await sql<{ id: number }>(
    `update casarotaria.familiar
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

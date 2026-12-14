import {
  parseAgendaStatus,
  parseDateTime,
  toPositiveInt,
  type AgendaStatus,
} from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { escapeLike, trunc } from "./text";

export type AgendaRow = {
  id: number;
  titulo: string;
  clube_id: number;
  responsavel_cdpes_id: number | null;
  inicio: string;
  fim: string;
  finalidade: string | null;
  status: AgendaStatus;
  clube_nome: string | null;
  clube_sigla: string | null;
  responsavel_nome: string | null;
};

const SELECT = `
  a.id, a.titulo, a.clube_id, a.responsavel_cdpes_id,
  a.inicio::text as inicio, a.fim::text as fim,
  a.finalidade, a.status,
  cl.nome as clube_nome, cl.sigla as clube_sigla,
  p.nome as responsavel_nome
`;

const FROM = `
  from casarotaria.agenda a
  join casarotaria.clube cl on cl.id = a.clube_id
  left join public.cdpes p on p.id = a.responsavel_cdpes_id
`;

async function assertClube(clubeId: number): Promise<void> {
  const rows = await sql<{ id: number }>(
    `select id from casarotaria.clube
     where id = $1 and is_deleted = 'f'
     limit 1`,
    [clubeId],
  );
  if (!rows[0]) throw new PortalHttpError(400, "Clube não encontrado.");
}

async function assertResponsavel(cdpesId: number | null): Promise<void> {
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
      "Responsável deve estar cadastrado em Pessoas (casarotaria).",
    );
  }
}

async function fetchById(id: number): Promise<AgendaRow | null> {
  const rows = await sql<AgendaRow>(
    `select ${SELECT} ${FROM}
     where a.id = $1 and a.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listAgenda(limit = 100): Promise<AgendaRow[]> {
  return sql<AgendaRow>(
    `select ${SELECT} ${FROM}
     where a.is_deleted = 'f'
     order by a.inicio desc, a.id desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

/** Key: id exact, or softseek by título. */
export async function lookupAgenda(input: {
  by: "id" | "titulo";
  q: string;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao" | "lista";
  matches: AgendaRow[];
  truncated?: boolean;
}> {
  const q = String(input.q ?? "").trim();
  if (!q) throw new Error("Informe o id ou o título do evento.");

  if (input.by === "id") {
    const id = toPositiveInt(q, "Agenda");
    const row = await fetchById(id);
    if (row) return { found: true, modo: "alteracao", matches: [row] };
    return { found: false, modo: "inclusao", matches: [] };
  }

  const pattern = `%${escapeLike(q)}%`;
  const limit = 40;
  const rows = await sql<AgendaRow>(
    `select ${SELECT} ${FROM}
     where a.is_deleted = 'f' and a.titulo ilike $1 escape '\\'
     order by a.inicio desc, a.id
     limit $2`,
    [pattern, limit + 1],
  );
  const truncated = rows.length > limit;
  const matches = truncated ? rows.slice(0, limit) : rows;
  if (matches.length === 0) return { found: false, modo: "inclusao", matches: [] };
  if (matches.length === 1) return { found: true, modo: "alteracao", matches };
  return { found: true, modo: "lista", matches, truncated };
}

export async function saveAgenda(input: {
  id?: unknown;
  titulo: unknown;
  clube_id: unknown;
  responsavel_cdpes_id?: unknown;
  inicio: unknown;
  fim: unknown;
  finalidade?: unknown;
  status?: unknown;
  createdBy?: string | null;
}): Promise<AgendaRow> {
  const titulo = trunc(String(input.titulo ?? ""), 200);
  if (!titulo) throw new Error("Título é obrigatório.");
  const clubeId = toPositiveInt(input.clube_id, "Clube");
  let responsavelId: number | null = null;
  if (
    input.responsavel_cdpes_id != null &&
    String(input.responsavel_cdpes_id).trim() !== ""
  ) {
    responsavelId = toPositiveInt(input.responsavel_cdpes_id, "Responsável");
  }
  const inicio = parseDateTime(input.inicio, "Início");
  const fim = parseDateTime(input.fim, "Término");
  if (new Date(fim).getTime() <= new Date(inicio).getTime()) {
    throw new Error("O término deve ser posterior ao início.");
  }
  const finalidade = trunc(
    input.finalidade == null ? null : String(input.finalidade),
    2000,
  );
  const status = parseAgendaStatus(input.status);
  const by = trunc(input.createdBy, 80);

  await assertClube(clubeId);
  await assertResponsavel(responsavelId);

  try {
    if (input.id != null && String(input.id).trim() !== "") {
      const id = toPositiveInt(input.id, "Agenda");
      const rows = await sql<{ id: number }>(
        `update casarotaria.agenda
         set titulo = $2, clube_id = $3, responsavel_cdpes_id = $4,
             inicio = $5::timestamptz, fim = $6::timestamptz,
             finalidade = $7, status = $8, updated_at = now()
         where id = $1 and is_deleted = 'f'
         returning id`,
        [
          id,
          titulo,
          clubeId,
          responsavelId,
          inicio,
          fim,
          finalidade,
          status,
        ],
      );
      if (!rows[0]) throw new PortalHttpError(404, "Agendamento não encontrado.");
      return (await fetchById(id))!;
    }

    const inserted = await sql<{ id: number }>(
      `insert into casarotaria.agenda
         (titulo, clube_id, responsavel_cdpes_id, inicio, fim, finalidade, status, created_by)
       values ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6, $7, $8)
       returning id`,
      [titulo, clubeId, responsavelId, inicio, fim, finalidade, status, by],
    );
    return (await fetchById(inserted[0]!.id))!;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("já está ocupado") || msg.includes("agenda_no_overlap")) {
      throw new PortalHttpError(
        409,
        "Este horário já está ocupado. Escolha outro período.",
      );
    }
    throw error;
  }
}

export async function softDeleteAgenda(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Agenda");
  const rows = await sql<{ id: number }>(
    `update casarotaria.agenda
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

import { parseTipocad, toPositiveInt } from "./casarotaria-api";
import { sql } from "./db";
import { PortalHttpError } from "./portal-errors";
import { trunc } from "./text";

export type InfobancRow = {
  id: number;
  tipocad: "F" | "J";
  cdpes_id: number | null;
  cdemp_id: number | null;
  banco: string | null;
  agencia: string | null;
  ccor: string | null;
  chpix: string | null;
  nome: string | null;
  documento: string | null;
};

const SELECT = `
  i.id, i.tipocad, i.cdpes_id, i.cdemp_id,
  i.banco, i.agencia, i.ccor, i.chpix,
  case when i.tipocad = 'F' then p.nome else coalesce(e.nome_fantasia, e.razao_social) end as nome,
  case when i.tipocad = 'F' then p.cpf else e.cnpj end as documento
`;

const FROM = `
  from casarotaria.infobanc i
  left join public.cdpes p on i.tipocad = 'F' and p.id = i.cdpes_id
  left join public.cdemp e on i.tipocad = 'J' and e.id = i.cdemp_id
`;

async function assertCadastro(tipocad: "F" | "J", id: number): Promise<void> {
  if (tipocad === "F") {
    const rows = await sql<{ id: number }>(
      `select c.id
       from casarotaria.pessoa l
       join public.cdpes c on c.id = l.cdpes_id
       where l.cdpes_id = $1 and l.is_deleted = 'f'
         and c.is_deleted = 'f' and c.owner_schema = 'casarotaria'
       limit 1`,
      [id],
    );
    if (!rows[0]) {
      throw new PortalHttpError(
        400,
        "Deve estar cadastrado em Pessoas (casarotaria).",
      );
    }
    return;
  }
  const rows = await sql<{ id: number }>(
    `select c.id
     from casarotaria.empresa l
     join public.cdemp c on c.id = l.cdemp_id
     where l.cdemp_id = $1 and l.is_deleted = 'f'
       and c.is_deleted = 'f' and c.owner_schema = 'casarotaria'
     limit 1`,
    [id],
  );
  if (!rows[0]) {
    throw new PortalHttpError(
      400,
      "Deve estar cadastrado em Empresas (casarotaria).",
    );
  }
}

async function fetchById(id: number): Promise<InfobancRow | null> {
  const rows = await sql<InfobancRow>(
    `select ${SELECT} ${FROM}
     where i.id = $1 and i.is_deleted = 'f'
     limit 1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listInfobanc(limit = 100): Promise<InfobancRow[]> {
  return sql<InfobancRow>(
    `select ${SELECT} ${FROM}
     where i.is_deleted = 'f'
     order by 6 nulls last, i.id
     limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

/** Key: tipocad + cdpes_id|cdemp_id (one multilinha record per cadastro). */
export async function lookupInfobanc(input: {
  tipocad: unknown;
  cdpes_id?: unknown;
  cdemp_id?: unknown;
}): Promise<{
  found: boolean;
  modo: "inclusao" | "alteracao";
  matches: InfobancRow[];
}> {
  const tipocad = parseTipocad(input.tipocad);
  const cadId =
    tipocad === "F"
      ? toPositiveInt(input.cdpes_id, "Pessoa")
      : toPositiveInt(input.cdemp_id, "Empresa");
  await assertCadastro(tipocad, cadId);

  const rows =
    tipocad === "F"
      ? await sql<InfobancRow>(
          `select ${SELECT} ${FROM}
           where i.is_deleted = 'f' and i.tipocad = 'F' and i.cdpes_id = $1
           limit 1`,
          [cadId],
        )
      : await sql<InfobancRow>(
          `select ${SELECT} ${FROM}
           where i.is_deleted = 'f' and i.tipocad = 'J' and i.cdemp_id = $1
           limit 1`,
          [cadId],
        );

  if (rows[0]) return { found: true, modo: "alteracao", matches: rows };
  return { found: false, modo: "inclusao", matches: [] };
}

function multilinha(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/\r\n/g, "\n").trimEnd();
  if (!s.trim()) return null;
  if (s.length > 8000) throw new Error(`${label} excede o tamanho permitido.`);
  return s;
}

export async function saveInfobanc(input: {
  id?: unknown;
  tipocad: unknown;
  cdpes_id?: unknown;
  cdemp_id?: unknown;
  banco?: unknown;
  agencia?: unknown;
  ccor?: unknown;
  chpix?: unknown;
  createdBy?: string | null;
}): Promise<InfobancRow> {
  const tipocad = parseTipocad(input.tipocad);
  const cdpesId =
    tipocad === "F" ? toPositiveInt(input.cdpes_id, "Pessoa") : null;
  const cdempId =
    tipocad === "J" ? toPositiveInt(input.cdemp_id, "Empresa") : null;
  await assertCadastro(tipocad, (cdpesId ?? cdempId)!);

  const banco = multilinha(input.banco, "Banco");
  const agencia = multilinha(input.agencia, "Agência");
  const ccor = multilinha(input.ccor, "Conta corrente");
  const chpix = multilinha(input.chpix, "Chave PIX");
  const by = trunc(input.createdBy, 80);

  if (input.id != null && String(input.id).trim() !== "") {
    const id = toPositiveInt(input.id, "Dados bancários");
    const rows = await sql<{ id: number }>(
      `update casarotaria.infobanc
       set tipocad = $2, cdpes_id = $3, cdemp_id = $4,
           banco = $5, agencia = $6, ccor = $7, chpix = $8,
           updated_at = now()
       where id = $1 and is_deleted = 'f'
       returning id`,
      [id, tipocad, cdpesId, cdempId, banco, agencia, ccor, chpix],
    );
    if (!rows[0]) throw new PortalHttpError(404, "Dados bancários não encontrados.");
    return (await fetchById(id))!;
  }

  const clash =
    tipocad === "F"
      ? await sql<{ id: number }>(
          `select id from casarotaria.infobanc
           where is_deleted = 'f' and tipocad = 'F' and cdpes_id = $1
           limit 1`,
          [cdpesId],
        )
      : await sql<{ id: number }>(
          `select id from casarotaria.infobanc
           where is_deleted = 'f' and tipocad = 'J' and cdemp_id = $1
           limit 1`,
          [cdempId],
        );
  if (clash[0]) {
    throw new PortalHttpError(
      409,
      "Já existem dados bancários para este cadastro. Busque pela chave para alterar.",
    );
  }

  const inserted = await sql<{ id: number }>(
    `insert into casarotaria.infobanc
       (tipocad, cdpes_id, cdemp_id, banco, agencia, ccor, chpix, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id`,
    [tipocad, cdpesId, cdempId, banco, agencia, ccor, chpix, by],
  );
  return (await fetchById(inserted[0]!.id))!;
}

export async function softDeleteInfobanc(idRaw: unknown): Promise<boolean> {
  const id = toPositiveInt(idRaw, "Dados bancários");
  const rows = await sql<{ id: number }>(
    `update casarotaria.infobanc
     set is_deleted = 't', updated_at = now()
     where id = $1 and is_deleted = 'f'
     returning id`,
    [id],
  );
  return Boolean(rows[0]);
}

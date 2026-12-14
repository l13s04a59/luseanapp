import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listAgenda,
  saveAgenda,
  softDeleteAgenda,
} from "@/lib/casarotaria-agenda";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Agenda",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const agenda = await withPortalSchema("casarotaria", () => listAgenda());
    return NextResponse.json(
      { ok: true, schema: "casarotaria", agenda },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar agenda.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Agenda",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    titulo?: unknown;
    clube_id?: unknown;
    responsavel_cdpes_id?: unknown;
    inicio?: unknown;
    fim?: unknown;
    finalidade?: unknown;
    status?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteAgenda(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Agendamento não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const item = await saveAgenda({
        id: parsed.body.id,
        titulo: parsed.body.titulo,
        clube_id: parsed.body.clube_id,
        responsavel_cdpes_id: parsed.body.responsavel_cdpes_id,
        inicio: parsed.body.inicio,
        fim: parsed.body.fim,
        finalidade: parsed.body.finalidade,
        status: parsed.body.status,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, item, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar agenda.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

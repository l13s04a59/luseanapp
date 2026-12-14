import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listFamiliares,
  saveFamiliar,
  softDeleteFamiliar,
} from "@/lib/casarotaria-familiar";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Familiares",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const url = new URL(request.url);
  try {
    const familiares = await withPortalSchema("casarotaria", () =>
      listFamiliares({ associado_id: url.searchParams.get("associado_id") }),
    );
    return NextResponse.json(
      { ok: true, schema: "casarotaria", familiares },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar familiares.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Familiares",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    associado_id?: unknown;
    tipo?: unknown;
    ordem?: unknown;
    nome?: unknown;
    sexo?: unknown;
    dtnasc?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteFamiliar(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Familiar não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const familiar = await saveFamiliar({
        id: parsed.body.id,
        associado_id: parsed.body.associado_id,
        tipo: parsed.body.tipo,
        ordem: parsed.body.ordem,
        nome: parsed.body.nome,
        sexo: parsed.body.sexo,
        dtnasc: parsed.body.dtnasc,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, familiar, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar familiar.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

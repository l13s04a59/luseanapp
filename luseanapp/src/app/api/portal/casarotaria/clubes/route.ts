import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { listClubes, saveClube, softDeleteClube } from "@/lib/casarotaria-clube";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Clubes",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const clubes = await withPortalSchema("casarotaria", () => listClubes());
    return NextResponse.json(
      { ok: true, schema: "casarotaria", clubes },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar clubes.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Clubes",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    nome?: unknown;
    sigla?: unknown;
    ativo?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteClube(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Clube não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const clube = await saveClube({
        id: parsed.body.id,
        nome: parsed.body.nome,
        sigla: parsed.body.sigla,
        ativo: parsed.body.ativo,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, clube, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar clube.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

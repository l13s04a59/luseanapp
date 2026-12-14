import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listAssociados,
  saveAssociado,
  softDeleteAssociado,
} from "@/lib/casarotaria-associado";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Associados",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const associados = await withPortalSchema("casarotaria", () =>
      listAssociados(),
    );
    return NextResponse.json(
      { ok: true, schema: "casarotaria", associados },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar associados.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Associados",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    cdpes_id?: unknown;
    clube_id?: unknown;
    cargo?: unknown;
    dtposse?: unknown;
    ativo?: unknown;
    observacoes?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteAssociado(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Associado não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const associado = await saveAssociado({
        id: parsed.body.id,
        cdpes_id: parsed.body.cdpes_id,
        clube_id: parsed.body.clube_id,
        cargo: parsed.body.cargo,
        dtposse: parsed.body.dtposse,
        ativo: parsed.body.ativo,
        observacoes: parsed.body.observacoes,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, associado, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar associado.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

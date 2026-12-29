import { NextResponse } from "next/server";
import { inativarCota, listCotas, saveCota } from "@/lib/cota";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cotistas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  try {
    const cotas = await withPortalSchema("lusefin", () =>
      listCotas({
        q: url.searchParams.get("q"),
        includeDeleted: url.searchParams.get("excluidos"),
      }),
    );
    return NextResponse.json(
      { ok: true, schema: "lusefin", cotas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar cotistas.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cotistas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    tipocad?: unknown;
    cdcad_id?: unknown;
    grupo?: unknown;
    cota?: unknown;
    renda?: unknown;
    parcela?: unknown;
    credito?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const body = parsed.body;

  try {
    return await withPortalSchema("lusefin", async () => {
      if (body.action === "inativar") {
        const done = await inativarCota(body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Cotista ativo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, inativada: true });
      }

      const row = await saveCota({
        id: body.id,
        tipocad: body.tipocad,
        cdcadId: body.cdcad_id,
        grupo: body.grupo,
        cota: body.cota,
        renda: body.renda,
        parcela: body.parcela,
        credito: body.credito,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, cota: row });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar cotista.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

import { NextResponse } from "next/server";
import { inativarCota, listCotasByCadastro, saveCota } from "@/lib/cota";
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
    "Cotas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  try {
    const cotas = await withPortalSchema("lusefin", () =>
      listCotasByCadastro(
        url.searchParams.get("tipocad"),
        url.searchParams.get("cdcad_id"),
      ),
    );
    return NextResponse.json(
      { ok: true, schema: "lusefin", cotas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar cotas.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cotas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    tipocad?: unknown;
    cdcad_id?: unknown;
    grupo?: unknown;
    cota?: unknown;
    renda?: unknown;
    parcela?: unknown;
    credito?: unknown;
    pep?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const body = parsed.body;
  const key = {
    tipocad: body.tipocad,
    cdcadId: body.cdcad_id,
    grupo: body.grupo,
    cota: body.cota,
  };

  try {
    return await withPortalSchema("lusefin", async () => {
      if (body.action === "inativar") {
        const done = await inativarCota(key);
        if (!done) {
          return NextResponse.json(
            { error: "Cota ativa não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, inativada: true });
      }

      const row = await saveCota({
        ...key,
        renda: body.renda,
        parcela: body.parcela,
        credito: body.credito,
        pep: body.pep,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, cota: row, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar cota.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listInfobanc,
  saveInfobanc,
  softDeleteInfobanc,
} from "@/lib/casarotaria-infobanc";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 32 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Dados bancários",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const registros = await withPortalSchema("casarotaria", () => listInfobanc());
    return NextResponse.json(
      { ok: true, schema: "casarotaria", registros },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar dados bancários.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Dados bancários",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    tipocad?: unknown;
    cdpes_id?: unknown;
    cdemp_id?: unknown;
    banco?: unknown;
    agencia?: unknown;
    ccor?: unknown;
    chpix?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteInfobanc(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Dados bancários não encontrados." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const registro = await saveInfobanc({
        id: parsed.body.id,
        tipocad: parsed.body.tipocad,
        cdpes_id: parsed.body.cdpes_id,
        cdemp_id: parsed.body.cdemp_id,
        banco: parsed.body.banco,
        agencia: parsed.body.agencia,
        ccor: parsed.body.ccor,
        chpix: parsed.body.chpix,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, registro, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Falha ao gravar dados bancários.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

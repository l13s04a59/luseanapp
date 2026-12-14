import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { lookupInfobanc } from "@/lib/casarotaria-infobanc";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 8 * 1024;

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lookup de dados bancários",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    tipocad?: unknown;
    cdpes_id?: unknown;
    cdemp_id?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await withPortalSchema("casarotaria", () =>
      lookupInfobanc({
        tipocad: parsed.body.tipocad,
        cdpes_id: parsed.body.cdpes_id,
        cdemp_id: parsed.body.cdemp_id,
      }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Falha no lookup de dados bancários.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

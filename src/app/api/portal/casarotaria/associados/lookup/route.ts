import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { lookupAssociado } from "@/lib/casarotaria-associado";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 8 * 1024;

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lookup de associados",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    by?: "chave" | "nome" | "cpf";
    cdpes_id?: unknown;
    clube_id?: unknown;
    q?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const by =
    parsed.body.by === "chave" || parsed.body.by === "cpf"
      ? parsed.body.by
      : "nome";

  try {
    const result = await withPortalSchema("casarotaria", () =>
      lookupAssociado({
        by,
        cdpes_id: parsed.body.cdpes_id,
        clube_id: parsed.body.clube_id,
        q: parsed.body.q,
      }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de associado.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

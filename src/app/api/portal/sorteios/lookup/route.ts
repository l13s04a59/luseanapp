import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { lookupSorteioConcurso } from "@/lib/sorteio";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Lookup de sorteios",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{ concurso?: unknown }>(
    request,
    MAX_BODY,
  );
  if (!parsed.ok) return parsed.response;

  try {
    const result = await withPortalSchema("lusefin", () =>
      lookupSorteioConcurso(parsed.body.concurso),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de sorteio.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

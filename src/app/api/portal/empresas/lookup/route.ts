import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { lookupEmpresaByCnpj } from "@/lib/empresa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function POST(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{ cnpj?: string }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await withPortalSchema(auth.schema, () =>
      lookupEmpresaByCnpj(auth.schema, parsed.body.cnpj ?? ""),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de empresa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

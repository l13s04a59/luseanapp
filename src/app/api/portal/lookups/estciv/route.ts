import { NextResponse } from "next/server";
import { withPortalSchema } from "@/lib/db";
import { listEstadosCivis } from "@/lib/pessoa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const items = await withPortalSchema(auth.schema, () => listEstadosCivis());
    return NextResponse.json(
      { ok: true, items },
      { headers: { "cache-control": "private, max-age=300" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar estado civil.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

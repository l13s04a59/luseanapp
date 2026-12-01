import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { lookupPessoaLusefin } from "@/lib/pessoa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Lookup de pessoas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    by?: "cpf" | "nome";
    q?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const by = parsed.body.by;
  if (by !== "cpf" && by !== "nome") {
    return NextResponse.json(
      { error: "by deve ser 'cpf' ou 'nome'." },
      { status: 400 },
    );
  }

  try {
    const result = await withPortalSchema("lusefin", () =>
      lookupPessoaLusefin({ by, q: parsed.body.q ?? "" }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de pessoa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

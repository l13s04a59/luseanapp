import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { lookupPessoa } from "@/lib/pessoa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function POST(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    by?: "cpf" | "nome";
    q?: string;
    /** Restrict to active `{schema}.pessoa` (Associados / domain pickers). */
    linkedOnly?: boolean;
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
    const result = await withPortalSchema(auth.schema, () =>
      lookupPessoa(auth.schema, {
        by,
        q: parsed.body.q ?? "",
        linkedOnly: Boolean(parsed.body.linkedOnly),
      }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de pessoa.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

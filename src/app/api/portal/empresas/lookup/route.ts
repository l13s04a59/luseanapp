import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { lookupEmpresa } from "@/lib/empresa";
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
    by?: "cnpj" | "nome_fantasia" | "nome";
    q?: string;
    /** Restrict to active `{schema}.empresa` (domain pickers). */
    linkedOnly?: boolean;
    /** @deprecated Prefer by=cnpj + q */
    cnpj?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  let by = parsed.body.by;
  let q = parsed.body.q ?? "";
  if (!by && parsed.body.cnpj) {
    by = "cnpj";
    q = parsed.body.cnpj;
  }
  if (by !== "cnpj" && by !== "nome_fantasia" && by !== "nome") {
    return NextResponse.json(
      { error: "by deve ser 'cnpj' ou 'nome'." },
      { status: 400 },
    );
  }

  try {
    const result = await withPortalSchema(auth.schema, () =>
      lookupEmpresa(auth.schema, {
        by,
        q,
        linkedOnly: Boolean(parsed.body.linkedOnly),
      }),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha no lookup de empresa.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

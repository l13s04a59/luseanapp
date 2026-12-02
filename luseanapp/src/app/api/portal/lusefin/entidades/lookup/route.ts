import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { lookupEmpresa } from "@/lib/empresa";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { lookupPessoa } from "@/lib/pessoa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

/**
 * LuseFin entity search in shared public tables.
 * F: by cpf | nome → public.cdpes
 * J: by cnpj | nome (razão social OR nome fantasia) → public.cdemp
 */
export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Busca de cadastro",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    tipo?: string;
    by?: string;
    q?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const tipo = String(parsed.body.tipo ?? "").toUpperCase();
  const by = parsed.body.by;
  const q = parsed.body.q ?? "";

  try {
    if (tipo === "F") {
      if (by !== "cpf" && by !== "nome") {
        return NextResponse.json(
          { error: "by deve ser 'cpf' ou 'nome'." },
          { status: 400 },
        );
      }
      const result = await withPortalSchema("lusefin", () =>
        lookupPessoa("lusefin", { by, q }),
      );
      return NextResponse.json(
        { ok: true, tipo: "F", ...result },
        { headers: { "cache-control": "private, no-store" } },
      );
    }
    if (tipo === "J") {
      if (by !== "cnpj" && by !== "nome") {
        return NextResponse.json(
          { error: "by deve ser 'cnpj' ou 'nome'." },
          { status: 400 },
        );
      }
      const result = await withPortalSchema("lusefin", () =>
        lookupEmpresa("lusefin", { by, q }),
      );
      return NextResponse.json(
        { ok: true, tipo: "J", ...result },
        { headers: { "cache-control": "private, no-store" } },
      );
    }
    return NextResponse.json(
      { error: "tipo deve ser 'F' ou 'J'." },
      { status: 400 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha na busca de cadastro.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

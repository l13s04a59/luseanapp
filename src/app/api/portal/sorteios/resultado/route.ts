import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { listResultadoSorteio } from "@/lib/sorteio";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

/**
 * POST { data: YYYY-MM-DD, concurso: number }
 * Lista resultado do sorteio de cotas (prêmios do concurso + distâncias por cota ativa).
 */
export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Resultado de sorteio",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    data?: unknown;
    concurso?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    const resultado = await withPortalSchema("lusefin", () =>
      listResultadoSorteio({
        data: parsed.body.data,
        concurso: parsed.body.concurso,
      }),
    );
    return NextResponse.json(
      { ok: true, schema: "lusefin", ...resultado },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao consultar resultado.";
    const status = /não encontrado|incompleto/i.test(message) ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

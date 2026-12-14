import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listDoacoes,
  saveDoacao,
  softDeleteDoacao,
} from "@/lib/casarotaria-doacao";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Doações",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const doacoes = await withPortalSchema("casarotaria", () => listDoacoes());
    return NextResponse.json(
      { ok: true, schema: "casarotaria", doacoes },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar doações.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Doações",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    data?: unknown;
    tipo?: unknown;
    doador_cdpes_id?: unknown;
    descricao?: unknown;
    quantidade?: unknown;
    unidade?: unknown;
    valor_estimado?: unknown;
    destino?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteDoacao(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Doação não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const doacao = await saveDoacao({
        id: parsed.body.id,
        data: parsed.body.data,
        tipo: parsed.body.tipo,
        doador_cdpes_id: parsed.body.doador_cdpes_id,
        descricao: parsed.body.descricao,
        quantidade: parsed.body.quantidade,
        unidade: parsed.body.unidade,
        valor_estimado: parsed.body.valor_estimado,
        destino: parsed.body.destino,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, doacao, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar doação.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

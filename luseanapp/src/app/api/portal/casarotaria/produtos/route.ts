import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listEntradasProduto,
  saveEntradaProduto,
  softDeleteEntradaProduto,
} from "@/lib/casarotaria-produto";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Produtos",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const produtos = await withPortalSchema("casarotaria", () =>
      listEntradasProduto(),
    );
    return NextResponse.json(
      { ok: true, schema: "casarotaria", produtos },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar produtos.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Produtos",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    data?: unknown;
    produto?: unknown;
    categoria?: unknown;
    quantidade?: unknown;
    unidade?: unknown;
    fornecedor_cdpes_id?: unknown;
    destino?: unknown;
    notas?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteEntradaProduto(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Entrada de produto não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const produto = await saveEntradaProduto({
        id: parsed.body.id,
        data: parsed.body.data,
        produto: parsed.body.produto,
        categoria: parsed.body.categoria,
        quantidade: parsed.body.quantidade,
        unidade: parsed.body.unidade,
        fornecedor_cdpes_id: parsed.body.fornecedor_cdpes_id,
        destino: parsed.body.destino,
        notas: parsed.body.notas,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, produto, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar produto.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

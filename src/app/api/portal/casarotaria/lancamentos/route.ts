import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import {
  listLancamentos,
  saveLancamento,
  softDeleteLancamento,
  sumLiquido,
} from "@/lib/casarotaria-lancamento";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lançamentos",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const [lancamentos, liquido] = await withPortalSchema("casarotaria", () =>
      Promise.all([listLancamentos(), sumLiquido()]),
    );
    return NextResponse.json(
      { ok: true, schema: "casarotaria", lancamentos, liquido },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar lançamentos.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Lançamentos",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    data?: unknown;
    tipo?: unknown;
    descricao?: unknown;
    valor?: unknown;
    conta_id?: unknown;
    tipocad?: unknown;
    cdpes_id?: unknown;
    cdemp_id?: unknown;
    origem_destino?: unknown;
    categoria?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteLancamento(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Lançamento não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const lancamento = await saveLancamento({
        id: parsed.body.id,
        data: parsed.body.data,
        tipo: parsed.body.tipo,
        descricao: parsed.body.descricao,
        valor: parsed.body.valor,
        conta_id: parsed.body.conta_id,
        tipocad: parsed.body.tipocad,
        cdpes_id: parsed.body.cdpes_id,
        cdemp_id: parsed.body.cdemp_id,
        origem_destino: parsed.body.origem_destino,
        categoria: parsed.body.categoria,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, lancamento, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar lançamento.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

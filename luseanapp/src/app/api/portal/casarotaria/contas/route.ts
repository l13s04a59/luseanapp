import { NextResponse } from "next/server";
import { requireCasarotariaSession } from "@/lib/casarotaria-api";
import { listContas, saveConta, softDeleteConta } from "@/lib/casarotaria-conta";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Contas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  try {
    const contas = await withPortalSchema("casarotaria", () => listContas());
    return NextResponse.json(
      { ok: true, schema: "casarotaria", contas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar contas.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

export async function POST(request: Request) {
  const auth = requireCasarotariaSession(
    await requirePortalApiSession(request),
    "Contas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    nome?: unknown;
    tipo?: unknown;
    banco_nome?: unknown;
    saldo_inicial?: unknown;
    ativo?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("casarotaria", async () => {
      if (parsed.body.action === "excluir") {
        const done = await softDeleteConta(parsed.body.id);
        if (!done) {
          return NextResponse.json(
            { error: "Conta não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, excluido: true });
      }
      const conta = await saveConta({
        id: parsed.body.id,
        nome: parsed.body.nome,
        tipo: parsed.body.tipo,
        banco_nome: parsed.body.banco_nome,
        saldo_inicial: parsed.body.saldo_inicial,
        ativo: parsed.body.ativo,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, conta, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar conta.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

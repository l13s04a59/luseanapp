import { NextResponse } from "next/server";
import { createCota, listCotas, softDeleteCota } from "@/lib/cota";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

function requireLusefin(
  auth: Awaited<ReturnType<typeof requirePortalApiSession>>,
) {
  if (!auth.ok) return auth;
  if (auth.schema !== "lusefin") {
    return {
      ok: false as const,
      status: 403,
      error: "Cotas disponíveis apenas no ambiente LUSEAN FINANÇAS.",
    };
  }
  return auth;
}

export async function GET(request: Request) {
  const auth = requireLusefin(await requirePortalApiSession(request));
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const cotas = await withPortalSchema("lusefin", () => listCotas());
    return NextResponse.json(
      { ok: true, schema: "lusefin", cotas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar cotas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = requireLusefin(await requirePortalApiSession(request));
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: number;
    grupo?: number;
    cota?: number;
    nome?: string;
    cpf?: string;
    celular?: string;
    email?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("lusefin", async () => {
      const body = parsed.body;
      if (body.action === "delete") {
        const id = Number(body.id);
        if (!Number.isFinite(id) || id <= 0) {
          return NextResponse.json({ error: "id inválido." }, { status: 400 });
        }
        const removed = await softDeleteCota(id);
        if (!removed) {
          return NextResponse.json(
            { error: "Cota não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, deleted: id });
      }

      const row = await createCota({
        grupo: body.grupo,
        cota: body.cota,
        person: {
          nome: body.nome,
          cpf: body.cpf,
          celular: body.celular,
          email: body.email,
        },
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, cota: row });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar cota.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

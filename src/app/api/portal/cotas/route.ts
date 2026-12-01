import { NextResponse } from "next/server";
import {
  listCotas,
  saveCota,
  softDeleteCotaByKey,
} from "@/lib/cota";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

export async function GET(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cotas",
  );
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
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cotas",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    excluir?: boolean;
    grupo?: unknown;
    cota?: unknown;
    nome?: string;
    cpf?: string;
    celular?: string;
    email?: string;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("lusefin", async () => {
      const body = parsed.body;
      const action = body.action === "delete" || body.excluir ? "delete" : "save";

      if (action === "delete") {
        const removed = await softDeleteCotaByKey(body.grupo, body.cota);
        if (!removed) {
          return NextResponse.json(
            { error: "Cota não encontrada." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, deleted: true });
      }

      const row = await saveCota({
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
      return NextResponse.json({ ok: true, cota: row, modo: "alteracao" });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar cota.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

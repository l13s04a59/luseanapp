import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";
import {
  lastSorteio,
  listSorteios,
  saveSorteio,
  softDeleteSorteio,
} from "@/lib/sorteio";

export const runtime = "nodejs";

const MAX_BODY = 16 * 1024;

export async function GET(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Sorteios",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const url = new URL(request.url);
  try {
    const [sorteios, ultimo] = await withPortalSchema("lusefin", async () => {
      const rows = await listSorteios({
        q: url.searchParams.get("q"),
        includeDeleted: url.searchParams.get("excluidos"),
      });
      const last = await lastSorteio();
      return [rows, last] as const;
    });
    return NextResponse.json(
      { ok: true, schema: "lusefin", sorteios, ultimo },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar sorteios.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Sorteios",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    id?: unknown;
    concurso?: unknown;
    data?: unknown;
    numero_sorteado?: unknown;
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("lusefin", async () => {
      const body = parsed.body;
      if (body.action === "delete" || body.action === "inativar") {
        const deleted = await softDeleteSorteio(body.id);
        if (!deleted) {
          return NextResponse.json(
            { error: "Sorteio não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, deleted: true });
      }

      const row = await saveSorteio({
        id: body.id,
        data: body.data,
        concurso: body.concurso,
        numeroSorteado: body.numero_sorteado,
        createdBy: auth.session.login,
      });
      return NextResponse.json({ ok: true, sorteio: row });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar sorteio.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

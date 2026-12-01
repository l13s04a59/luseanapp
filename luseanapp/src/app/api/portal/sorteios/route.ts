import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requireLusefinSession } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import {
  listSorteios,
  saveSorteioConcurso,
  softDeleteSorteioConcurso,
  type SorteioPremioInput,
} from "@/lib/sorteio";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

export async function GET(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Sorteios",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const sorteios = await withPortalSchema("lusefin", () => listSorteios());
    return NextResponse.json(
      { ok: true, schema: "lusefin", sorteios },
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
    excluir?: boolean;
    concurso?: number;
    data?: string;
    premios?: SorteioPremioInput[];
  }>(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema("lusefin", async () => {
      const body = parsed.body;
      const action = body.action === "delete" || body.excluir ? "delete" : "save";

      if (action === "delete") {
        const concurso = Number(body.concurso);
        if (!Number.isFinite(concurso) || concurso <= 0) {
          return NextResponse.json(
            { error: "concurso inválido." },
            { status: 400 },
          );
        }
        const deleted = await softDeleteSorteioConcurso(concurso);
        if (!deleted) {
          return NextResponse.json(
            { error: "Concurso não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, deleted, concurso });
      }

      const rows = await saveSorteioConcurso({
        data: body.data,
        concurso: body.concurso,
        premios: body.premios ?? [],
        createdBy: auth.session.login,
      });
      return NextResponse.json({
        ok: true,
        sorteios: rows,
        modo: "alteracao",
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar sorteio.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import {
  saveCdempById,
  upsertCdemp,
  getEmpresaById,
  type CdempInput,
} from "@/lib/empresa";
import { requireLusefinSession } from "@/lib/lusefin-api";
import {
  getPessoaById,
  saveCdpesById,
  upsertCdpes,
  type CdpesInput,
} from "@/lib/pessoa";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

/**
 * Gravar entidade (public.cdpes / public.cdemp) scoped to the LuseFin session.
 * All writes set/require owner_schema = 'lusefin'. Never soft-deletes public rows.
 */
export async function POST(request: Request) {
  const auth = requireLusefinSession(
    await requirePortalApiSession(request),
    "Cadastro de entidades",
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = await readJsonBodyLimited<
    Record<string, unknown> & { tipo?: string; id?: unknown }
  >(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  const body = parsed.body;
  const tipo = String(body.tipo ?? "").toUpperCase();
  const idNum = Number(body.id);
  const id = Number.isInteger(idNum) && idNum > 0 ? idNum : null;

  try {
    return await withPortalSchema("lusefin", async () => {
      if (tipo === "F") {
        const fields = body as CdpesInput;
        if (id !== null) {
          const pessoa = await saveCdpesById("lusefin", id, fields);
          return NextResponse.json({
            ok: true,
            tipo: "F",
            cdcadId: pessoa.cdpes_id,
            pessoa,
            modo: "alteracao",
          });
        }
        const { cdpesId } = await upsertCdpes("lusefin", fields);
        const pessoa = await getPessoaById("lusefin", cdpesId);
        return NextResponse.json({
          ok: true,
          tipo: "F",
          cdcadId: cdpesId,
          pessoa,
          modo: "alteracao",
        });
      }
      if (tipo === "J") {
        const fields = body as CdempInput;
        if (id !== null) {
          const empresa = await saveCdempById("lusefin", id, fields);
          return NextResponse.json({
            ok: true,
            tipo: "J",
            cdcadId: empresa.cdemp_id,
            empresa,
            modo: "alteracao",
          });
        }
        const { cdempId } = await upsertCdemp("lusefin", fields);
        const empresa = await getEmpresaById("lusefin", cdempId);
        return NextResponse.json({
          ok: true,
          tipo: "J",
          cdcadId: cdempId,
          empresa,
          modo: "alteracao",
        });
      }
      return NextResponse.json(
        { error: "tipo deve ser 'F' ou 'J'." },
        { status: 400 },
      );
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar cadastro.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

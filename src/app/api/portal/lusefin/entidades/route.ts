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

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

/**
 * Gravar entidade (public.cdpes / public.cdemp) from the LuseFin session.
 * No schema link table: the cota is the only link. Never soft-deletes public rows.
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
          const pessoa = await saveCdpesById(id, fields);
          return NextResponse.json({
            ok: true,
            tipo: "F",
            cdcadId: pessoa.cdpes_id,
            pessoa,
            modo: "alteracao",
          });
        }
        const { cdpesId } = await upsertCdpes(fields);
        const pessoa = await getPessoaById(cdpesId);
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
          const empresa = await saveCdempById(id, fields);
          return NextResponse.json({
            ok: true,
            tipo: "J",
            cdcadId: empresa.cdemp_id,
            empresa,
            modo: "alteracao",
          });
        }
        const { cdempId } = await upsertCdemp(fields);
        const empresa = await getEmpresaById(cdempId);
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
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

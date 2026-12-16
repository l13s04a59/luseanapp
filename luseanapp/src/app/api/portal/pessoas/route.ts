import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { LUSEFIN_NO_LINK_MESSAGE } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";
import {
  getPessoaById,
  listLinkedPessoas,
  savePessoaById,
  softDeletePessoaLink,
  upsertCdpesAndLink,
  type CdpesInput,
} from "@/lib/pessoa";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

export async function GET(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.schema === "lusefin") {
    return NextResponse.json(
      { error: LUSEFIN_NO_LINK_MESSAGE },
      { status: 403 },
    );
  }

  try {
    const pessoas = await withPortalSchema(auth.schema, () =>
      listLinkedPessoas(auth.schema),
    );
    return NextResponse.json(
      { ok: true, schema: auth.schema, pessoas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar pessoas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.schema === "lusefin") {
    return NextResponse.json(
      { error: LUSEFIN_NO_LINK_MESSAGE },
      { status: 403 },
    );
  }

  const parsed = await readJsonBodyLimited<
    CdpesInput & {
      action?: string;
      excluir?: boolean;
      cdpes_id?: number;
    }
  >(request, MAX_BODY);
  if (!parsed.ok) return parsed.response;

  try {
    return await withPortalSchema(auth.schema, async () => {
      const body = parsed.body;

      if (
        body.action === "unlink" ||
        body.action === "delete" ||
        body.excluir === true
      ) {
        const id = Number(body.cdpes_id);
        if (!Number.isFinite(id) || id <= 0) {
          return NextResponse.json(
            { error: "cdpes_id inválido." },
            { status: 400 },
          );
        }
        // Soft-delete vínculo only — public.cdpes stays.
        const removed = await softDeletePessoaLink(auth.schema, id);
        if (!removed) {
          return NextResponse.json(
            { error: "Vínculo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, unlinked: id, deleted: true });
      }

      const fields: CdpesInput = {
        cpf: body.cpf,
        nome: body.nome,
        dtnasc: body.dtnasc,
        pai: body.pai,
        mae: body.mae,
        endlogr: body.endlogr,
        endnum: body.endnum,
        endcompl: body.endcompl,
        endbai: body.endbai,
        endcid: body.endcid,
        enduf: body.enduf,
        cep: body.cep,
        email: body.email,
        celular: body.celular,
        fone2: body.fone2,
        redsoc: body.redsoc,
        sexo: body.sexo,
        escolar: body.escolar,
        estciv: body.estciv,
        ocupacao: body.ocupacao,
      };

      const cdpesId = Number(body.cdpes_id);
      if (Number.isInteger(cdpesId) && cdpesId > 0) {
        const pessoa = await savePessoaById(
          auth.schema,
          cdpesId,
          fields,
          auth.session.login,
        );
        return NextResponse.json({
          ok: true,
          cdpesId: pessoa.cdpes_id,
          pessoa,
          modo: "alteracao",
          schema: auth.schema,
        });
      }

      const result = await upsertCdpesAndLink(
        auth.schema,
        fields,
        auth.session.login,
      );
      const pessoa = await getPessoaById(auth.schema, result.cdpesId);

      return NextResponse.json({
        ok: true,
        cdpesId: result.cdpesId,
        linked: result.linked,
        pessoa,
        modo: "alteracao",
        schema: auth.schema,
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar pessoa.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import {
  getPessoaLusefinById,
  listLinkedPessoas,
  savePessoaLusefinById,
  softDeletePessoaLink,
  upsertCdpesAndLink,
} from "@/lib/pessoa";

export const runtime = "nodejs";

const MAX_BODY = 64 * 1024;

export async function GET(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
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

  const parsed = await readJsonBodyLimited<{
    action?: string;
    excluir?: boolean;
    cdpes_id?: number;
    cpf?: string;
    nome?: string;
    celular?: string;
    email?: string;
  }>(request, MAX_BODY);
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
        const removed = await softDeletePessoaLink(auth.schema, id);
        if (!removed) {
          return NextResponse.json(
            { error: "Vínculo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, unlinked: id, deleted: true });
      }

      // Alteração por id (manutenção LuseFin)
      const cdpesId = Number(body.cdpes_id);
      if (Number.isFinite(cdpesId) && cdpesId > 0) {
        if (auth.schema === "lusefin") {
          const pessoa = await savePessoaLusefinById(
            cdpesId,
            {
              cpf: body.cpf,
              nome: body.nome,
              celular: body.celular,
              email: body.email,
            },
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
      }

      const result = await upsertCdpesAndLink(
        auth.schema,
        {
          cpf: body.cpf,
          nome: body.nome,
          celular: body.celular,
          email: body.email,
        },
        auth.session.login,
      );

      const pessoa =
        auth.schema === "lusefin"
          ? await getPessoaLusefinById(result.cdpesId)
          : null;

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
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

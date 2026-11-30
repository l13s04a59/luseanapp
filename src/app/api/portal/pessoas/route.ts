import { NextResponse } from "next/server";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import {
  listLinkedPessoas,
  softDeletePessoaLink,
  upsertCdpesAndLink,
} from "@/lib/pessoa";

export const runtime = "nodejs";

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

  try {
    const body = (await request.json()) as {
      action?: string;
      cdpes_id?: number;
      cpf?: string;
      nome?: string;
      celular?: string;
      email?: string;
    };

    return await withPortalSchema(auth.schema, async () => {
      if (body.action === "unlink") {
        const id = Number(body.cdpes_id);
        if (!Number.isFinite(id) || id <= 0) {
          return NextResponse.json({ error: "cdpes_id inválido." }, { status: 400 });
        }
        const removed = await softDeletePessoaLink(auth.schema, id);
        if (!removed) {
          return NextResponse.json(
            { error: "Vínculo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, unlinked: id });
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

      return NextResponse.json({
        ok: true,
        cdpesId: result.cdpesId,
        linked: result.linked,
        schema: auth.schema,
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar pessoa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

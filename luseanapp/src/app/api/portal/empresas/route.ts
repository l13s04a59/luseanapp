import { NextResponse } from "next/server";
import {
  listLinkedEmpresas,
  softDeleteEmpresaLink,
  upsertCdempAndLink,
} from "@/lib/empresa";
import { withPortalSchema } from "@/lib/db";
import { requirePortalApiSession } from "@/lib/portal-api-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requirePortalApiSession(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const empresas = await withPortalSchema(auth.schema, () =>
      listLinkedEmpresas(auth.schema),
    );
    return NextResponse.json(
      { ok: true, schema: auth.schema, empresas },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao listar empresas.";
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
      cdemp_id?: number;
      razao_social?: string;
      nome_fantasia?: string;
      cnpj?: string;
      segmento?: string;
      contato_principal?: string;
      telefone?: string;
      email?: string;
      end_logradouro?: string;
      end_numero?: string;
      end_complemento?: string;
      end_bairro?: string;
      end_cidade?: string;
      end_uf?: string;
      end_cep?: string;
      site?: string;
      inscricao_estadual?: string;
      inscricao_municipal?: string;
      observacoes?: string;
    };

    return await withPortalSchema(auth.schema, async () => {
      if (body.action === "unlink") {
        const id = Number(body.cdemp_id);
        if (!Number.isFinite(id) || id <= 0) {
          return NextResponse.json({ error: "cdemp_id inválido." }, { status: 400 });
        }
        const removed = await softDeleteEmpresaLink(auth.schema, id);
        if (!removed) {
          return NextResponse.json(
            { error: "Vínculo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, unlinked: id });
      }

      const result = await upsertCdempAndLink(
        auth.schema,
        {
          razao_social: body.razao_social,
          nome_fantasia: body.nome_fantasia,
          cnpj: body.cnpj,
          segmento: body.segmento,
          contato_principal: body.contato_principal,
          telefone: body.telefone,
          email: body.email,
          end_logradouro: body.end_logradouro,
          end_numero: body.end_numero,
          end_complemento: body.end_complemento,
          end_bairro: body.end_bairro,
          end_cidade: body.end_cidade,
          end_uf: body.end_uf,
          end_cep: body.end_cep,
          site: body.site,
          inscricao_estadual: body.inscricao_estadual,
          inscricao_municipal: body.inscricao_municipal,
          observacoes: body.observacoes,
        },
        auth.session.login,
      );

      return NextResponse.json({
        ok: true,
        cdempId: result.cdempId,
        linked: result.linked,
        schema: auth.schema,
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar empresa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

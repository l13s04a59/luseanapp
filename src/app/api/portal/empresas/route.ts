import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/cursor-api-auth";
import { withPortalSchema } from "@/lib/db";
import {
  getEmpresaById,
  listLinkedEmpresas,
  saveEmpresaById,
  softDeleteEmpresaLink,
  upsertCdempAndLink,
  type CdempInput,
} from "@/lib/empresa";
import { LUSEFIN_NO_LINK_MESSAGE } from "@/lib/lusefin-api";
import { requirePortalApiSession } from "@/lib/portal-api-auth";
import { portalErrorStatus } from "@/lib/portal-errors";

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

  if (auth.schema === "lusefin") {
    return NextResponse.json(
      { error: LUSEFIN_NO_LINK_MESSAGE },
      { status: 403 },
    );
  }

  const parsed = await readJsonBodyLimited<{
    action?: string;
    excluir?: boolean;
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
        const id = Number(body.cdemp_id);
        if (!Number.isFinite(id) || id <= 0) {
          return NextResponse.json(
            { error: "cdemp_id inválido." },
            { status: 400 },
          );
        }
        const removed = await softDeleteEmpresaLink(auth.schema, id);
        if (!removed) {
          return NextResponse.json(
            { error: "Vínculo não encontrado." },
            { status: 404 },
          );
        }
        return NextResponse.json({ ok: true, unlinked: id, deleted: true });
      }

      const fields: CdempInput = {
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
      };

      const cdempId = Number(body.cdemp_id);
      if (Number.isInteger(cdempId) && cdempId > 0) {
        const empresa = await saveEmpresaById(
          auth.schema,
          cdempId,
          fields,
          auth.session.login,
        );
        return NextResponse.json({
          ok: true,
          cdempId: empresa.cdemp_id,
          empresa,
          modo: "alteracao",
          schema: auth.schema,
        });
      }

      const result = await upsertCdempAndLink(
        auth.schema,
        fields,
        auth.session.login,
      );

      const empresa = await getEmpresaById(auth.schema, result.cdempId);
      return NextResponse.json({
        ok: true,
        cdempId: result.cdempId,
        linked: result.linked,
        empresa,
        modo: "alteracao",
        schema: auth.schema,
      });
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao gravar empresa.";
    return NextResponse.json(
      { error: message },
      { status: portalErrorStatus(error, 400) },
    );
  }
}

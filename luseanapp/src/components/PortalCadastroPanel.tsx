"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { LinkedPessoa } from "@/lib/pessoa";
import type { PortalSchemaId } from "@/lib/portal-schemas";
import {
  emptyEmpresaForm,
  empresaFormFromRecord,
  empresaFormToInput,
  PortalEmpresaFields,
  type EmpresaFormState,
} from "./PortalEmpresaFields";
import {
  emptyPessoaForm,
  pessoaFormFromRecord,
  pessoaFormToInput,
  PortalPessoaFields,
  type PessoaFormState,
} from "./PortalPessoaFields";

type Tab = "pessoas" | "empresas";

type Props = {
  schema: PortalSchemaId;
  schemaLabel: string;
};

export function PortalCadastroPanel({ schema, schemaLabel }: Props) {
  const [tab, setTab] = useState<Tab>("pessoas");
  const [pessoas, setPessoas] = useState<LinkedPessoa[]>([]);
  const [empresas, setEmpresas] = useState<LinkedEmpresa[]>([]);
  const [pessoaForm, setPessoaForm] = useState<PessoaFormState>(emptyPessoaForm);
  const [empresaForm, setEmpresaForm] =
    useState<EmpresaFormState>(emptyEmpresaForm);
  const [editPessoaId, setEditPessoaId] = useState<number | null>(null);
  const [editEmpresaId, setEditEmpresaId] = useState<number | null>(null);
  const [escolarOptions, setEscolarOptions] = useState<
    { id: number; escol: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, eRes, escRes] = await Promise.all([
        fetch("/api/portal/pessoas", { cache: "no-store" }),
        fetch("/api/portal/empresas", { cache: "no-store" }),
        fetch("/api/portal/lookups/escolar", { cache: "no-store" }),
      ]);
      const pData = (await pRes.json()) as {
        ok?: boolean;
        error?: string;
        pessoas?: LinkedPessoa[];
      };
      const eData = (await eRes.json()) as {
        ok?: boolean;
        error?: string;
        empresas?: LinkedEmpresa[];
      };
      const escData = (await escRes.json()) as {
        ok?: boolean;
        items?: { id: number; escol: string }[];
      };
      if (!pRes.ok || !pData.ok) {
        throw new Error(pData.error || "Falha ao carregar pessoas.");
      }
      if (!eRes.ok || !eData.ok) {
        throw new Error(eData.error || "Falha ao carregar empresas.");
      }
      setPessoas(pData.pessoas ?? []);
      setEmpresas(eData.empresas ?? []);
      if (escRes.ok && escData.ok) {
        setEscolarOptions(escData.items ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function savePessoa(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/pessoas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...pessoaFormToInput(pessoaForm),
          cdpes_id: editPessoaId ?? undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        pessoa?: LinkedPessoa;
        cdpesId?: number;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao gravar pessoa.");
      }
      if (data.pessoa) {
        setEditPessoaId(data.pessoa.cdpes_id);
        setPessoaForm(pessoaFormFromRecord(data.pessoa));
      } else if (data.cdpesId) {
        setEditPessoaId(data.cdpesId);
      }
      setOkMsg(
        "Pessoa gravada (public.cdpes) e vínculo deste ambiente mantido. Exclusão remove só o vínculo.",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function saveEmpresa(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/empresas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(empresaFormToInput(empresaForm)),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        empresa?: LinkedEmpresa;
        cdempId?: number;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao gravar empresa.");
      }
      if (data.empresa) {
        setEditEmpresaId(data.empresa.cdemp_id);
        setEmpresaForm(empresaFormFromRecord(data.empresa));
      } else if (data.cdempId) {
        setEditEmpresaId(data.cdempId);
      }
      setOkMsg(
        "Empresa gravada (public.cdemp) e vínculo deste ambiente mantido. Exclusão remove só o vínculo.",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function unlinkPessoa(id: number) {
    if (!confirm("Remover só o vínculo neste ambiente? (public.cdpes permanece)"))
      return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/pessoas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "unlink", cdpes_id: id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao remover vínculo.");
      }
      if (editPessoaId === id) {
        setEditPessoaId(null);
        setPessoaForm(emptyPessoaForm());
      }
      setOkMsg("Vínculo de pessoa removido (soft-delete no schema).");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover.");
    } finally {
      setSaving(false);
    }
  }

  async function unlinkEmpresa(id: number) {
    if (
      !confirm("Remover só o vínculo neste ambiente? (public.cdemp permanece)")
    )
      return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/empresas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "unlink", cdemp_id: id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao remover vínculo.");
      }
      if (editEmpresaId === id) {
        setEditEmpresaId(null);
        setEmpresaForm(emptyEmpresaForm());
      }
      setOkMsg("Vínculo de empresa removido (soft-delete no schema).");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="portal-cadastro">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Cadastros compartilhados</h2>
        <p className="portal-data-hint">
          Dados completos em <code>public.cdpes</code> / <code>public.cdemp</code>{" "}
          + vínculo em{" "}
          <code>
            {schema}.pessoa
          </code>{" "}
          /{" "}
          <code>
            {schema}.empresa
          </code>{" "}
          — <strong>{schemaLabel}</strong>. Remover vínculo não apaga o public.
        </p>
      </header>

      <div className="portal-tabs" role="tablist" aria-label="Tipo de cadastro">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pessoas"}
          className={tab === "pessoas" ? "portal-tab is-active" : "portal-tab"}
          onClick={() => setTab("pessoas")}
        >
          Pessoas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "empresas"}
          className={tab === "empresas" ? "portal-tab is-active" : "portal-tab"}
          onClick={() => setTab("empresas")}
        >
          Empresas
        </button>
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? (
        <p className="portal-ok-text" role="status">
          {okMsg}
        </p>
      ) : null}

      {tab === "pessoas" ? (
        <div className="portal-cadastro-pane" role="tabpanel">
          <form className="portal-crud-form" onSubmit={savePessoa} noValidate>
            <h3 className="portal-data-subtitle">
              {editPessoaId
                ? `Alterar pessoa #${editPessoaId}`
                : "Nova / atualizar pessoa"}
            </h3>
            <PortalPessoaFields
              value={pessoaForm}
              onChange={setPessoaForm}
              escolarOptions={escolarOptions}
              disabled={saving}
            />
            <div className="portal-manut-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={saving || loading}
              >
                {saving ? "Gravando…" : "Salvar pessoa"}
              </button>
              <button
                type="button"
                className="portal-btn portal-btn-secondary"
                disabled={saving}
                onClick={() => {
                  setEditPessoaId(null);
                  setPessoaForm(emptyPessoaForm());
                }}
              >
                Limpar
              </button>
            </div>
          </form>

          <h3 className="portal-data-subtitle">Vinculadas neste ambiente</h3>
          {loading ? (
            <p className="portal-data-hint">Carregando…</p>
          ) : pessoas.length === 0 ? (
            <p className="portal-data-hint">Nenhuma pessoa vinculada ainda.</p>
          ) : (
            <ul className="portal-crud-list" role="list">
              {pessoas.map((p) => (
                <li key={p.cdpes_id}>
                  <div>
                    <strong>{p.nome || "(sem nome)"}</strong>
                    <span className="portal-crud-meta">
                      #{p.cdpes_id}
                      {p.cpf ? ` · CPF ${p.cpf}` : ""}
                      {p.celular ? ` · ${p.celular}` : ""}
                      {p.endcid ? ` · ${p.endcid}/${p.enduf ?? ""}` : ""}
                    </span>
                  </div>
                  <div className="portal-manut-actions">
                    <button
                      type="button"
                      className="portal-linkish"
                      disabled={saving}
                      onClick={() => {
                        setEditPessoaId(p.cdpes_id);
                        setPessoaForm(pessoaFormFromRecord(p));
                        setOkMsg("Dados de public.cdpes carregados na tela.");
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost portal-unlink-btn"
                      disabled={saving}
                      onClick={() => unlinkPessoa(p.cdpes_id)}
                    >
                      Remover vínculo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="portal-cadastro-pane" role="tabpanel">
          <form className="portal-crud-form" onSubmit={saveEmpresa} noValidate>
            <h3 className="portal-data-subtitle">
              {editEmpresaId
                ? `Alterar empresa #${editEmpresaId}`
                : "Nova / atualizar empresa"}
            </h3>
            <PortalEmpresaFields
              value={empresaForm}
              onChange={setEmpresaForm}
              disabled={saving}
            />
            <div className="portal-manut-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={saving || loading}
              >
                {saving ? "Gravando…" : "Salvar empresa"}
              </button>
              <button
                type="button"
                className="portal-btn portal-btn-secondary"
                disabled={saving}
                onClick={() => {
                  setEditEmpresaId(null);
                  setEmpresaForm(emptyEmpresaForm());
                }}
              >
                Limpar
              </button>
            </div>
          </form>

          <h3 className="portal-data-subtitle">Vinculadas neste ambiente</h3>
          {loading ? (
            <p className="portal-data-hint">Carregando…</p>
          ) : empresas.length === 0 ? (
            <p className="portal-data-hint">Nenhuma empresa vinculada ainda.</p>
          ) : (
            <ul className="portal-crud-list" role="list">
              {empresas.map((em) => (
                <li key={em.cdemp_id}>
                  <div>
                    <strong>{em.razao_social}</strong>
                    <span className="portal-crud-meta">
                      #{em.cdemp_id} · CNPJ {em.cnpj}
                      {em.end_cidade
                        ? ` · ${em.end_cidade}/${em.end_uf ?? ""}`
                        : ""}
                    </span>
                  </div>
                  <div className="portal-manut-actions">
                    <button
                      type="button"
                      className="portal-linkish"
                      disabled={saving}
                      onClick={() => {
                        setEditEmpresaId(em.cdemp_id);
                        setEmpresaForm(empresaFormFromRecord(em));
                        setOkMsg("Dados de public.cdemp carregados na tela.");
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost portal-unlink-btn"
                      disabled={saving}
                      onClick={() => unlinkEmpresa(em.cdemp_id)}
                    >
                      Remover vínculo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

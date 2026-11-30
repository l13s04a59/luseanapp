"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { LinkedPessoa } from "@/lib/pessoa";
import type { PortalSchemaId } from "@/lib/portal-schemas";

type Tab = "pessoas" | "empresas";

type Props = {
  schema: PortalSchemaId;
  schemaLabel: string;
};

const emptyPessoa = { nome: "", cpf: "", celular: "", email: "" };
const emptyEmpresa = {
  razao_social: "",
  nome_fantasia: "",
  cnpj: "",
  segmento: "",
  contato_principal: "",
  telefone: "",
  email: "",
  end_cidade: "",
  end_uf: "",
  end_cep: "",
};

export function PortalCadastroPanel({ schema, schemaLabel }: Props) {
  const [tab, setTab] = useState<Tab>("pessoas");
  const [pessoas, setPessoas] = useState<LinkedPessoa[]>([]);
  const [empresas, setEmpresas] = useState<LinkedEmpresa[]>([]);
  const [pessoaForm, setPessoaForm] = useState(emptyPessoa);
  const [empresaForm, setEmpresaForm] = useState(emptyEmpresa);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, eRes] = await Promise.all([
        fetch("/api/portal/pessoas", { cache: "no-store" }),
        fetch("/api/portal/empresas", { cache: "no-store" }),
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
      if (!pRes.ok || !pData.ok) {
        throw new Error(pData.error || "Falha ao carregar pessoas.");
      }
      if (!eRes.ok || !eData.ok) {
        throw new Error(eData.error || "Falha ao carregar empresas.");
      }
      setPessoas(pData.pessoas ?? []);
      setEmpresas(eData.empresas ?? []);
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
        body: JSON.stringify(pessoaForm),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao gravar pessoa.");
      }
      setPessoaForm(emptyPessoa);
      setOkMsg("Pessoa gravada e vinculada a este ambiente.");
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
        body: JSON.stringify(empresaForm),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao gravar empresa.");
      }
      setEmpresaForm(emptyEmpresa);
      setOkMsg("Empresa gravada e vinculada a este ambiente.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function unlinkPessoa(id: number) {
    if (!confirm("Remover o vínculo desta pessoa neste ambiente?")) return;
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
      setOkMsg("Vínculo de pessoa removido.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover.");
    } finally {
      setSaving(false);
    }
  }

  async function unlinkEmpresa(id: number) {
    if (!confirm("Remover o vínculo desta empresa neste ambiente?")) return;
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
      setOkMsg("Vínculo de empresa removido.");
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
          Pessoas (<code>public.cdpes</code>) e empresas (
          <code>public.cdemp</code>) com vínculo em{" "}
          <code>
            {schema}.pessoa
          </code>{" "}
          /{" "}
          <code>
            {schema}.empresa
          </code>{" "}
          — ambiente <strong>{schemaLabel}</strong>.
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
            <h3 className="portal-data-subtitle">Nova / atualizar pessoa</h3>
            <p className="portal-data-hint">
              CPF com 11 dígitos atualiza o cadastro existente; sem CPF cria
              novo registro.
            </p>
            <div className="portal-form-grid">
              <label className="portal-login-field">
                <span>Nome</span>
                <input
                  value={pessoaForm.nome}
                  onChange={(e) =>
                    setPessoaForm((f) => ({ ...f, nome: e.target.value }))
                  }
                  maxLength={40}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>CPF</span>
                <input
                  value={pessoaForm.cpf}
                  onChange={(e) =>
                    setPessoaForm((f) => ({ ...f, cpf: e.target.value }))
                  }
                  inputMode="numeric"
                  placeholder="somente dígitos"
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Celular</span>
                <input
                  value={pessoaForm.celular}
                  onChange={(e) =>
                    setPessoaForm((f) => ({ ...f, celular: e.target.value }))
                  }
                  maxLength={20}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>E-mail</span>
                <input
                  type="email"
                  value={pessoaForm.email}
                  onChange={(e) =>
                    setPessoaForm((f) => ({ ...f, email: e.target.value }))
                  }
                  maxLength={40}
                  disabled={saving}
                />
              </label>
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={saving || loading}
            >
              {saving ? "Gravando…" : "Salvar pessoa"}
            </button>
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
                      {p.email ? ` · ${p.email}` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost portal-unlink-btn"
                    disabled={saving}
                    onClick={() => unlinkPessoa(p.cdpes_id)}
                  >
                    Remover vínculo
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="portal-cadastro-pane" role="tabpanel">
          <form className="portal-crud-form" onSubmit={saveEmpresa} noValidate>
            <h3 className="portal-data-subtitle">Nova / atualizar empresa</h3>
            <p className="portal-data-hint">
              CNPJ com 14 dígitos é obrigatório; se já existir em{" "}
              <code>public.cdemp</code>, atualiza e vincula a este schema.
            </p>
            <div className="portal-form-grid">
              <label className="portal-login-field portal-span-2">
                <span>Razão social *</span>
                <input
                  required
                  value={empresaForm.razao_social}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({
                      ...f,
                      razao_social: e.target.value,
                    }))
                  }
                  maxLength={200}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Nome fantasia</span>
                <input
                  value={empresaForm.nome_fantasia}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({
                      ...f,
                      nome_fantasia: e.target.value,
                    }))
                  }
                  maxLength={200}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>CNPJ *</span>
                <input
                  required
                  value={empresaForm.cnpj}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({ ...f, cnpj: e.target.value }))
                  }
                  inputMode="numeric"
                  placeholder="somente dígitos"
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Segmento</span>
                <input
                  value={empresaForm.segmento}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({ ...f, segmento: e.target.value }))
                  }
                  maxLength={120}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Contato principal</span>
                <input
                  value={empresaForm.contato_principal}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({
                      ...f,
                      contato_principal: e.target.value,
                    }))
                  }
                  maxLength={120}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Telefone</span>
                <input
                  value={empresaForm.telefone}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({ ...f, telefone: e.target.value }))
                  }
                  maxLength={20}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>E-mail</span>
                <input
                  type="email"
                  value={empresaForm.email}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({ ...f, email: e.target.value }))
                  }
                  maxLength={200}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>Cidade</span>
                <input
                  value={empresaForm.end_cidade}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({
                      ...f,
                      end_cidade: e.target.value,
                    }))
                  }
                  maxLength={120}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>UF</span>
                <input
                  value={empresaForm.end_uf}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({
                      ...f,
                      end_uf: e.target.value.toUpperCase(),
                    }))
                  }
                  maxLength={2}
                  disabled={saving}
                />
              </label>
              <label className="portal-login-field">
                <span>CEP</span>
                <input
                  value={empresaForm.end_cep}
                  onChange={(e) =>
                    setEmpresaForm((f) => ({ ...f, end_cep: e.target.value }))
                  }
                  inputMode="numeric"
                  placeholder="8 dígitos"
                  disabled={saving}
                />
              </label>
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={saving || loading}
            >
              {saving ? "Gravando…" : "Salvar empresa"}
            </button>
          </form>

          <h3 className="portal-data-subtitle">Vinculadas neste ambiente</h3>
          {loading ? (
            <p className="portal-data-hint">Carregando…</p>
          ) : empresas.length === 0 ? (
            <p className="portal-data-hint">Nenhuma empresa vinculada ainda.</p>
          ) : (
            <ul className="portal-crud-list" role="list">
              {empresas.map((emp) => (
                <li key={emp.cdemp_id}>
                  <div>
                    <strong>{emp.razao_social}</strong>
                    <span className="portal-crud-meta">
                      #{emp.cdemp_id} · CNPJ {emp.cnpj}
                      {emp.nome_fantasia ? ` · ${emp.nome_fantasia}` : ""}
                      {emp.end_cidade
                        ? ` · ${emp.end_cidade}${emp.end_uf ? `/${emp.end_uf}` : ""}`
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost portal-unlink-btn"
                    disabled={saving}
                    onClick={() => unlinkEmpresa(emp.cdemp_id)}
                  >
                    Remover vínculo
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { LinkedPessoa, PessoaLookupMatch } from "@/lib/pessoa";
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
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "./SoftSeekCombo";

type Tab = "pessoas" | "empresas";
type Modo = "idle" | "inclusao" | "alteracao" | "lista";
type PessoaBy = "cpf" | "nome";
type EmpresaBy = "nome_fantasia" | "cnpj";

type Props = {
  schema: PortalSchemaId;
  schemaLabel: string;
};

export function PortalCadastroPanel({ schema, schemaLabel }: Props) {
  const [tab, setTab] = useState<Tab>("pessoas");
  const [pessoas, setPessoas] = useState<LinkedPessoa[]>([]);
  const [empresas, setEmpresas] = useState<LinkedEmpresa[]>([]);
  const [escolarOptions, setEscolarOptions] = useState<
    { id: number; escol: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // —— Pessoas (chave + softseek) ——
  const [pBy, setPBy] = useState<PessoaBy>("nome");
  const [pQ, setPQ] = useState("");
  const [pModo, setPModo] = useState<Modo>("idle");
  const [pMatches, setPMatches] = useState<PessoaLookupMatch[]>([]);
  const [pTruncated, setPTruncated] = useState(false);
  const [pActive, setPActive] = useState(0);
  const [editPessoaId, setEditPessoaId] = useState<number | null>(null);
  const [pessoaForm, setPessoaForm] = useState<PessoaFormState>(emptyPessoaForm);
  const [pExcluir, setPExcluir] = useState(false);

  // —— Empresas (nome fantasia softseek) ——
  const [eBy, setEBy] = useState<EmpresaBy>("nome_fantasia");
  const [eQ, setEQ] = useState("");
  const [eModo, setEModo] = useState<Modo>("idle");
  const [eMatches, setEMatches] = useState<LinkedEmpresa[]>([]);
  const [eTruncated, setETruncated] = useState(false);
  const [eActive, setEActive] = useState(0);
  const [editEmpresaId, setEditEmpresaId] = useState<number | null>(null);
  const [empresaForm, setEmpresaForm] =
    useState<EmpresaFormState>(emptyEmpresaForm);
  const [eExcluir, setEExcluir] = useState(false);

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

  function clearMsgs() {
    setError(null);
    setOkMsg(null);
  }

  function limparPessoa() {
    setPQ("");
    setPModo("idle");
    setPMatches([]);
    setPTruncated(false);
    setPActive(0);
    setEditPessoaId(null);
    setPessoaForm(emptyPessoaForm());
    setPExcluir(false);
    clearMsgs();
  }

  function limparEmpresa() {
    setEQ("");
    setEModo("idle");
    setEMatches([]);
    setETruncated(false);
    setEActive(0);
    setEditEmpresaId(null);
    setEmpresaForm(emptyEmpresaForm());
    setEExcluir(false);
    clearMsgs();
  }

  function fillPessoa(m: PessoaLookupMatch) {
    setEditPessoaId(m.cdpes_id);
    setPessoaForm(pessoaFormFromRecord(m));
    setPModo("alteracao");
    setPMatches([]);
    setPTruncated(false);
    setPExcluir(false);
    setPQ(m.nome ?? m.cpf ?? pQ);
  }

  function fillEmpresa(m: LinkedEmpresa) {
    setEditEmpresaId(m.cdemp_id);
    setEmpresaForm(empresaFormFromRecord(m));
    setEModo("alteracao");
    setEMatches([]);
    setETruncated(false);
    setEExcluir(false);
    setEQ(m.nome_fantasia || m.razao_social || eQ);
  }

  const pOptions: SoftSeekOption[] = pMatches.map((m) => ({
    id: m.cdpes_id,
    label: m.nome || "(sem nome)",
    detail: [
      m.cpf ? `CPF ${m.cpf}` : null,
      `#${m.cdpes_id}`,
      m.endcid ? `${m.endcid}/${m.enduf ?? ""}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
  }));

  const eOptions: SoftSeekOption[] = eMatches.map((m) => ({
    id: m.cdemp_id,
    label: m.nome_fantasia || m.razao_social || "(sem fantasia)",
    detail: [
      m.razao_social && m.nome_fantasia ? m.razao_social : null,
      `CNPJ ${m.cnpj}`,
      `#${m.cdemp_id}`,
    ]
      .filter(Boolean)
      .join(" · "),
  }));

  async function buscarPessoa(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    clearMsgs();
    setPExcluir(false);
    try {
      const res = await fetch("/api/portal/pessoas/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ by: pBy, q: pQ }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        modo?: Modo;
        matches?: PessoaLookupMatch[];
        truncated?: boolean;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha no lookup.");
      const matches = data.matches ?? [];
      setPTruncated(Boolean(data.truncated));
      setPActive(0);
      if (data.modo === "lista") {
        setPModo("lista");
        setPMatches(matches);
        setEditPessoaId(null);
        setOkMsg(
          data.truncated
            ? "Muitos resultados — refine o nome ou escolha no combo (↑↓ Enter)."
            : "Escolha no combo (↑↓) e confirme com Enter.",
        );
      } else if (data.modo === "alteracao" && matches[0]) {
        fillPessoa(matches[0]);
        setOkMsg("Registro encontrado — modo Alteração.");
      } else {
        setPModo("inclusao");
        setEditPessoaId(null);
        setPMatches([]);
        const blank = emptyPessoaForm();
        if (pBy === "nome") blank.nome = pQ;
        if (pBy === "cpf") blank.cpf = pQ.replace(/\D/g, "");
        setPessoaForm(blank);
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no lookup.");
      setPModo("idle");
    } finally {
      setSaving(false);
    }
  }

  async function buscarEmpresa(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    clearMsgs();
    setEExcluir(false);
    try {
      const res = await fetch("/api/portal/empresas/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ by: eBy, q: eQ }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        modo?: Modo;
        matches?: LinkedEmpresa[];
        record?: LinkedEmpresa;
        truncated?: boolean;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha no lookup.");
      const matches =
        data.matches ?? (data.record ? [data.record] : []);
      setETruncated(Boolean(data.truncated));
      setEActive(0);
      if (data.modo === "lista") {
        setEModo("lista");
        setEMatches(matches);
        setEditEmpresaId(null);
        setOkMsg(
          data.truncated
            ? "Muitos resultados — refine o nome fantasia ou escolha no combo."
            : "Escolha no combo (↑↓) e confirme com Enter.",
        );
      } else if (data.modo === "alteracao" && matches[0]) {
        fillEmpresa(matches[0]);
        setOkMsg("Registro encontrado — modo Alteração.");
      } else {
        setEModo("inclusao");
        setEditEmpresaId(null);
        setEMatches([]);
        const blank = emptyEmpresaForm();
        if (eBy === "nome_fantasia") blank.nome_fantasia = eQ;
        if (eBy === "cnpj") blank.cnpj = eQ.replace(/\D/g, "");
        setEmpresaForm(blank);
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no lookup.");
      setEModo("idle");
    } finally {
      setSaving(false);
    }
  }

  async function savePessoa(e: FormEvent) {
    e.preventDefault();
    if (pModo !== "inclusao" && pModo !== "alteracao") return;
    setSaving(true);
    clearMsgs();
    try {
      const res = await fetch("/api/portal/pessoas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: pExcluir ? "delete" : "save",
          excluir: pExcluir,
          cdpes_id: editPessoaId ?? undefined,
          ...pessoaFormToInput(pessoaForm),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deleted?: boolean;
        pessoa?: LinkedPessoa;
        cdpesId?: number;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao gravar pessoa.");
      }
      if (pExcluir || data.deleted) {
        limparPessoa();
        setOkMsg("Vínculo removido (soft-delete no schema). public.cdpes permanece.");
        await load();
        return;
      }
      if (data.pessoa) {
        fillPessoa(data.pessoa);
      } else if (data.cdpesId) {
        setEditPessoaId(data.cdpesId);
        setPModo("alteracao");
      }
      setOkMsg(
        "Pessoa gravada (public.cdpes) e vínculo deste ambiente mantido.",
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
    if (eModo !== "inclusao" && eModo !== "alteracao") return;
    setSaving(true);
    clearMsgs();
    try {
      if (eExcluir && editEmpresaId != null) {
        const res = await fetch("/api/portal/empresas", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "unlink",
            cdemp_id: editEmpresaId,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Falha ao remover vínculo.");
        }
        limparEmpresa();
        setOkMsg(
          "Vínculo de empresa removido (soft-delete no schema). public.cdemp permanece.",
        );
        await load();
        return;
      }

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
        fillEmpresa(data.empresa);
      } else if (data.cdempId) {
        setEditEmpresaId(data.cdempId);
        setEModo("alteracao");
      }
      setOkMsg(
        "Empresa gravada (public.cdemp) e vínculo deste ambiente mantido.",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="portal-cadastro">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Cadastros compartilhados</h2>
        <p className="portal-data-hint">
          Busca por chave (softseek) em <code>public.cdpes</code> /{" "}
          <code>public.cdemp</code> + vínculo em{" "}
          <code>
            {schema}.pessoa
          </code>{" "}
          /{" "}
          <code>
            {schema}.empresa
          </code>{" "}
          — <strong>{schemaLabel}</strong>. Confirme no combo se o registro já
          existe antes de incluir.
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
        <div className="portal-cadastro-pane portal-manut" role="tabpanel">
          <form className="portal-form-grid" onSubmit={buscarPessoa}>
            <label>
              Buscar por
              <select
                value={pBy}
                onChange={(e) => {
                  setPBy(e.target.value as PessoaBy);
                  setPMatches([]);
                  setPModo("idle");
                }}
              >
                <option value="nome">Nome (softseek)</option>
                <option value="cpf">CPF</option>
              </select>
            </label>
            <label>
              {pBy === "cpf" ? "CPF" : "Nome"}
              <input
                value={pQ}
                onChange={(e) => {
                  setPQ(e.target.value);
                  if (pModo === "lista") setPModo("idle");
                }}
                onKeyDown={(ev) =>
                  softSeekKeyDown(ev, {
                    open: pModo === "lista",
                    options: pOptions,
                    activeIndex: pActive,
                    onActiveIndexChange: setPActive,
                    onSelect: (_opt, index) => {
                      const m = pMatches[index];
                      if (!m) return;
                      fillPessoa(m);
                      setOkMsg("Registro selecionado — modo Alteração.");
                    },
                    onClose: () => {
                      setPMatches([]);
                      setPModo("idle");
                    },
                  })
                }
                required
                disabled={saving}
              />
            </label>
            <button type="submit" className="portal-btn" disabled={saving}>
              Buscar
            </button>
          </form>

          <SoftSeekCombo
            open={pModo === "lista"}
            options={pOptions}
            activeIndex={pActive}
            onActiveIndexChange={setPActive}
            truncated={pTruncated}
            onSelect={(_opt, index) => {
              const m = pMatches[index];
              if (!m) return;
              fillPessoa(m);
              setOkMsg("Registro selecionado — modo Alteração.");
            }}
            onClose={() => {
              setPMatches([]);
              setPModo("idle");
            }}
          />

          {pModo === "inclusao" || pModo === "alteracao" ? (
            <form className="portal-manut-body portal-crud-form" onSubmit={savePessoa}>
              <h3 className="portal-data-subtitle">
                Modo:{" "}
                {pModo === "alteracao"
                  ? `Alteração #${editPessoaId}`
                  : "Inclusão"}
              </h3>
              <PortalPessoaFields
                value={pessoaForm}
                onChange={setPessoaForm}
                escolarOptions={escolarOptions}
                disabled={saving}
              />
              {pModo === "alteracao" ? (
                <label className="portal-excluir">
                  <input
                    type="checkbox"
                    checked={pExcluir}
                    onChange={(e) => setPExcluir(e.target.checked)}
                  />{" "}
                  Quer Excluir? (só vínculo neste ambiente — public permanece)
                </label>
              ) : null}
              <div className="portal-manut-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || loading}
                >
                  {saving ? "Gravando…" : "Gravar"}
                </button>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={saving}
                  onClick={limparPessoa}
                >
                  Limpar / Nova
                </button>
              </div>
            </form>
          ) : null}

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
                    </span>
                  </div>
                  <div className="portal-manut-actions">
                    <button
                      type="button"
                      className="portal-linkish"
                      disabled={saving}
                      onClick={() => {
                        fillPessoa(p);
                        setOkMsg("Dados de public.cdpes carregados — modo Alteração.");
                      }}
                    >
                      Selecionar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="portal-cadastro-pane portal-manut" role="tabpanel">
          <form className="portal-form-grid" onSubmit={buscarEmpresa}>
            <label>
              Buscar por
              <select
                value={eBy}
                onChange={(e) => {
                  setEBy(e.target.value as EmpresaBy);
                  setEMatches([]);
                  setEModo("idle");
                }}
              >
                <option value="nome_fantasia">Nome fantasia (softseek)</option>
                <option value="cnpj">CNPJ</option>
              </select>
            </label>
            <label>
              {eBy === "cnpj" ? "CNPJ" : "Nome fantasia"}
              <input
                value={eQ}
                onChange={(e) => {
                  setEQ(e.target.value);
                  if (eModo === "lista") setEModo("idle");
                }}
                onKeyDown={(ev) =>
                  softSeekKeyDown(ev, {
                    open: eModo === "lista",
                    options: eOptions,
                    activeIndex: eActive,
                    onActiveIndexChange: setEActive,
                    onSelect: (_opt, index) => {
                      const m = eMatches[index];
                      if (!m) return;
                      fillEmpresa(m);
                      setOkMsg("Registro selecionado — modo Alteração.");
                    },
                    onClose: () => {
                      setEMatches([]);
                      setEModo("idle");
                    },
                  })
                }
                required
                disabled={saving}
              />
            </label>
            <button type="submit" className="portal-btn" disabled={saving}>
              Buscar
            </button>
          </form>

          <SoftSeekCombo
            open={eModo === "lista"}
            options={eOptions}
            activeIndex={eActive}
            onActiveIndexChange={setEActive}
            truncated={eTruncated}
            onSelect={(_opt, index) => {
              const m = eMatches[index];
              if (!m) return;
              fillEmpresa(m);
              setOkMsg("Registro selecionado — modo Alteração.");
            }}
            onClose={() => {
              setEMatches([]);
              setEModo("idle");
            }}
          />

          {eModo === "inclusao" || eModo === "alteracao" ? (
            <form
              className="portal-manut-body portal-crud-form"
              onSubmit={saveEmpresa}
            >
              <h3 className="portal-data-subtitle">
                Modo:{" "}
                {eModo === "alteracao"
                  ? `Alteração #${editEmpresaId}`
                  : "Inclusão"}
              </h3>
              <PortalEmpresaFields
                value={empresaForm}
                onChange={setEmpresaForm}
                disabled={saving}
              />
              {eModo === "alteracao" ? (
                <label className="portal-excluir">
                  <input
                    type="checkbox"
                    checked={eExcluir}
                    onChange={(e) => setEExcluir(e.target.checked)}
                  />{" "}
                  Quer Excluir? (só vínculo neste ambiente — public permanece)
                </label>
              ) : null}
              <div className="portal-manut-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || loading}
                >
                  {saving ? "Gravando…" : "Gravar"}
                </button>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={saving}
                  onClick={limparEmpresa}
                >
                  Limpar / Nova
                </button>
              </div>
            </form>
          ) : null}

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
                    <strong>
                      {em.nome_fantasia || em.razao_social}
                    </strong>
                    <span className="portal-crud-meta">
                      #{em.cdemp_id} · CNPJ {em.cnpj}
                    </span>
                  </div>
                  <div className="portal-manut-actions">
                    <button
                      type="button"
                      className="portal-linkish"
                      disabled={saving}
                      onClick={() => {
                        fillEmpresa(em);
                        setOkMsg(
                          "Dados de public.cdemp carregados — modo Alteração.",
                        );
                      }}
                    >
                      Selecionar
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

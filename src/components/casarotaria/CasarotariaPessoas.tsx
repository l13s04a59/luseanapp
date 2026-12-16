"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { formatCpf } from "@/lib/br-format";
import type { LinkedPessoa } from "@/lib/pessoa";
import {
  emptyPessoaForm,
  pessoaFormFromRecord,
  pessoaFormToInput,
  usePessoaLookups,
  PortalPessoaFields,
  type PessoaFormState,
} from "@/components/PortalPessoaFields";
import { fmtDate, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaPessoasProps = {
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

type SearchBy = "nome" | "cpf";

function dash(v: string | null | undefined): string {
  return v && String(v).trim() ? String(v) : "—";
}

export function CasarotariaPessoas({
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaPessoasProps) {
  const { escolarOptions, estcivOptions } = usePessoaLookups();
  const [mode, setMode] = useState<"list" | "form">("list");
  const [searchBy, setSearchBy] = useState<SearchBy>("nome");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<LinkedPessoa[]>([]);
  const [searched, setSearched] = useState(false);
  const [truncated, setTruncated] = useState(false);
  /** 0 = Novo Cadastro; 1..n = matches[i-1] */
  const [activeIndex, setActiveIndex] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [editOwnerSchema, setEditOwnerSchema] = useState<string | null>(null);
  const [editLinked, setEditLinked] = useState(false);
  const [form, setForm] = useState<PessoaFormState>(emptyPessoaForm);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listLen = matches.length + 1; // + Novo Cadastro
  const foreignCadastro =
    editId != null &&
    editOwnerSchema != null &&
    editOwnerSchema !== "casarotaria";

  const runSearch = useCallback(async () => {
    const q = query.trim();
    if (!q) {
      const res = await fetch("/api/portal/pessoas", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        pessoas?: LinkedPessoa[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Falha ao carregar pessoas.");
      }
      setMatches(data.pessoas ?? []);
      setTruncated(false);
      setSearched(true);
      setActiveIndex((data.pessoas?.length ?? 0) > 0 ? 1 : 0);
      return;
    }

    const data = await postJson<{
      matches?: LinkedPessoa[];
      truncated?: boolean;
    }>("/api/portal/pessoas/lookup", {
      by: searchBy,
      q: searchBy === "cpf" ? q.replace(/\D/g, "") : q,
    });
    const next = data.matches ?? [];
    setMatches(next);
    setTruncated(Boolean(data.truncated));
    setSearched(true);
    setActiveIndex(next.length > 0 ? 1 : 0);
  }, [query, searchBy]);

  useEffect(() => {
    void runSearch().catch((err) =>
      setError(err instanceof Error ? err.message : "Falha ao carregar."),
    );
    // Seed list once on mount (empty query → all vínculos + cdpes join).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setError]);

  function openNovo() {
    setEditId(null);
    setEditOwnerSchema(null);
    setEditLinked(false);
    setForm(emptyPessoaForm());
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(p: LinkedPessoa) {
    setEditId(p.cdpes_id);
    setEditOwnerSchema(p.owner_schema ?? null);
    setEditLinked(Boolean(p.linked));
    setForm(pessoaFormFromRecord(p));
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function activateSelection(index: number) {
    if (index <= 0) {
      openNovo();
      return;
    }
    const p = matches[index - 1];
    if (p) openEdit(p);
  }

  function cancel() {
    setMode("list");
    setEditId(null);
    setEditOwnerSchema(null);
    setEditLinked(false);
    setForm(emptyPessoaForm());
    queueMicrotask(() => searchInputRef.current?.focus());
  }

  async function excluir(p: LinkedPessoa) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/pessoas", {
        excluir: true,
        cdpes_id: p.cdpes_id,
      });
      setOkMsg("Vínculo removido (soft-delete).");
      await runSearch();
      await onReload();
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir.");
    } finally {
      setSaving(false);
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = await postJson<{ pessoa?: LinkedPessoa; cdpesId?: number }>(
        "/api/portal/pessoas",
        {
          ...(editId != null ? { cdpes_id: editId } : {}),
          ...pessoaFormToInput(form),
        },
      );
      if (data.pessoa) {
        setEditId(data.pessoa.cdpes_id);
        setEditOwnerSchema(data.pessoa.owner_schema ?? null);
        setEditLinked(Boolean(data.pessoa.linked ?? true));
        setForm(pessoaFormFromRecord(data.pessoa));
      } else if (data.cdpesId) {
        setEditId(data.cdpesId);
        setEditLinked(true);
      }
      setOkMsg(
        foreignCadastro
          ? "Vínculo casarotaria.pessoa gravado (cadastro compartilhado)."
          : "Pessoa gravada.",
      );
      await runSearch();
      await onReload();
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  function onSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && searched) {
      e.preventDefault();
      setActiveIndex((i) => (i < listLen - 1 ? i + 1 : 0));
      return;
    }
    if (e.key === "ArrowUp" && searched) {
      e.preventDefault();
      setActiveIndex((i) => (i > 0 ? i - 1 : listLen - 1));
      return;
    }
    if (e.key === "Escape" && searched) {
      e.preventDefault();
      setSearched(false);
      setActiveIndex(0);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (searched) {
        activateSelection(activeIndex);
        return;
      }
      void runSearch().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
    }
  }

  async function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await runSearch();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  return (
    <CasarotariaCrudShell
      title="Pessoas (cdpes)"
      count={searched ? matches.length : 0}
      mode={mode}
    >
      {mode === "list" ? (
        <>
          <form className="cr-pessoas-search" onSubmit={onSearchSubmit}>
            <label className="cr-pessoas-search-field">
              <span>Buscar por</span>
              <select
                value={searchBy}
                disabled={saving}
                onChange={(e) => {
                  setSearchBy(e.target.value as SearchBy);
                  setSearched(false);
                  setActiveIndex(0);
                }}
              >
                <option value="nome">Nome</option>
                <option value="cpf">CPF</option>
              </select>
            </label>
            <label className="cr-pessoas-search-field cr-pessoas-search-q">
              <span>{searchBy === "cpf" ? "CPF" : "Parte do nome"}</span>
              <input
                ref={searchInputRef}
                value={query}
                disabled={saving}
                placeholder={
                  searchBy === "cpf" ? "000.000.000-00" : "Digite parte do nome"
                }
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (searched) setSearched(false);
                }}
                onKeyDown={onSearchKeyDown}
                autoComplete="off"
              />
            </label>
            <p className="cr-pessoas-search-hint">
              {searched
                ? `Tecle ENTER sobre o item selecionado · ↑ ↓ para navegar${
                    truncated ? " · lista truncada, refine a busca" : ""
                  }`
                : "Tecle ENTER para pesquisar"}
            </p>
          </form>

          {searched ? (
            <>
              <CasarotariaTable
                columns={["Nome", "CPF", "Nascimento", "Cidade", "Celular"]}
                isEmpty={false}
              >
                <tr
                  className={
                    activeIndex === 0 ? "cr-row-active cr-row-novo" : "cr-row-novo"
                  }
                  onClick={() => setActiveIndex(0)}
                  onDoubleClick={openNovo}
                >
                  <td colSpan={5}>
                    <strong>Novo Cadastro</strong>
                    <span className="cr-row-novo-hint">
                      {" "}
                      — Tecle ENTER sobre o item selecionado
                    </span>
                  </td>
                  <td className="cr-table-actions" />
                </tr>
                {matches.map((p, i) => {
                  const idx = i + 1;
                  return (
                    <tr
                      key={p.cdpes_id}
                      className={activeIndex === idx ? "cr-row-active" : undefined}
                      onClick={() => setActiveIndex(idx)}
                      onDoubleClick={() => openEdit(p)}
                    >
                      <td>{dash(p.nome)}</td>
                      <td>{p.cpf ? formatCpf(p.cpf) : "—"}</td>
                      <td>{fmtDate(p.dtnasc)}</td>
                      <td>{dash(p.endcid)}</td>
                      <td>{dash(p.celular)}</td>
                      <CasarotariaRowActions
                        disabled={saving}
                        deleteDisabled={!p.linked}
                        onEdit={() => openEdit(p)}
                        onDelete={() => void excluir(p)}
                      />
                    </tr>
                  );
                })}
              </CasarotariaTable>
            </>
          ) : (
            <p className="cr-pessoas-search-hint">
              Informe nome ou CPF e tecle ENTER para buscar em public.cdpes
              (vazio lista os vínculos casarotaria.pessoa).
            </p>
          )}
        </>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          {foreignCadastro ? (
            <p className="cr-pessoas-search-hint">
              Cadastro compartilhado (owner_schema={editOwnerSchema}). Gravar
              cria/reativa o vínculo em casarotaria.pessoa sem alterar a
              titularidade.
              {!editLinked ? " Ainda sem vínculo local." : ""}
            </p>
          ) : null}
          <PortalPessoaFields
            value={form}
            onChange={setForm}
            escolarOptions={escolarOptions}
            estcivOptions={estcivOptions}
            disabled={saving || foreignCadastro}
            sexoOptions={["M", "F"]}
          />
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

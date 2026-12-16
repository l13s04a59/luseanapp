"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  PRODUTO_CATEGORIAS,
  PRODUTO_CATEGORIA_LABELS,
  type ProdutoCategoria,
} from "@/lib/casarotaria-api";
import type { EntradaProdutoRow } from "@/lib/casarotaria-produto";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalDateInput } from "@/components/PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { fmtDate, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaProdutosProps = {
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function CasarotariaProdutos({
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaProdutosProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [produtos, setProdutos] = useState<EntradaProdutoRow[]>([]);
  const [editId, setEditId] = useState<number | null>(null);
  const [data, setData] = useState("");
  const [produto, setProduto] = useState("");
  const [categoria, setCategoria] = useState<ProdutoCategoria | "">("");
  const [quantidade, setQuantidade] = useState("");
  const [unidade, setUnidade] = useState("");
  const [fornecedorId, setFornecedorId] = useState<number | null>(null);
  const [fornecedorQ, setFornecedorQ] = useState("");
  const [fornecedorMatches, setFornecedorMatches] = useState<
    PessoaLookupMatch[]
  >([]);
  const [fornecedorOpen, setFornecedorOpen] = useState(false);
  const [fornecedorActive, setFornecedorActive] = useState(0);
  const [destino, setDestino] = useState("");
  const [notas, setNotas] = useState("");

  const fornecedorOptions: SoftSeekOption[] = useMemo(
    () =>
      fornecedorMatches.map((m) => ({
        id: m.cdpes_id,
        label: m.nome ?? `#${m.cdpes_id}`,
        detail: m.cpf ?? undefined,
      })),
    [fornecedorMatches],
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/portal/casarotaria/produtos", {
      cache: "no-store",
    });
    const json = (await res.json()) as {
      ok?: boolean;
      produtos?: EntradaProdutoRow[];
      error?: string;
    };
    if (!res.ok || !json.ok) {
      throw new Error(json.error || "Falha ao carregar produtos.");
    }
    setProdutos(json.produtos ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) =>
      setError(err instanceof Error ? err.message : "Falha ao carregar."),
    );
  }, [load, setError]);

  function resetForm() {
    setEditId(null);
    setData("");
    setProduto("");
    setCategoria("");
    setQuantidade("");
    setUnidade("");
    setFornecedorId(null);
    setFornecedorQ("");
    setFornecedorMatches([]);
    setFornecedorOpen(false);
    setDestino("");
    setNotas("");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(row: EntradaProdutoRow) {
    setEditId(row.id);
    setData(row.data ? String(row.data).slice(0, 10) : "");
    setProduto(row.produto);
    setCategoria(row.categoria);
    setQuantidade(row.quantidade ?? "");
    setUnidade(row.unidade ?? "");
    setFornecedorId(row.fornecedor_cdpes_id);
    setFornecedorQ(row.fornecedor_nome ?? "");
    setFornecedorMatches([]);
    setFornecedorOpen(false);
    setDestino(row.destino ?? "");
    setNotas(row.notas ?? "");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function buscarFornecedor() {
    const q = fornecedorQ.trim();
    if (!q) return;
    const by = q.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
    const dataRes = await postJson<{ matches: PessoaLookupMatch[] }>(
      "/api/portal/pessoas/lookup",
      {
        by,
        q: by === "cpf" ? q.replace(/\D/g, "") : q,
        linkedOnly: true,
      },
    );
    setFornecedorMatches(dataRes.matches);
    setFornecedorActive(0);
    setFornecedorOpen(true);
    if (dataRes.matches.length === 1) {
      const m = dataRes.matches[0]!;
      setFornecedorId(m.cdpes_id);
      setFornecedorQ(m.nome ?? "");
      setFornecedorOpen(false);
    }
  }

  function onFornecedorKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !fornecedorOpen) {
      e.preventDefault();
      void buscarFornecedor().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: fornecedorOpen,
      options: fornecedorOptions,
      activeIndex: fornecedorActive,
      onActiveIndexChange: setFornecedorActive,
      onSelect: (opt) => {
        setFornecedorId(Number(opt.id));
        setFornecedorQ(opt.label);
        setFornecedorOpen(false);
      },
      onClose: () => setFornecedorOpen(false),
    });
  }

  async function excluir(row: EntradaProdutoRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/produtos", {
        action: "excluir",
        id: row.id,
      });
      setOkMsg("Entrada excluída (soft-delete).");
      await load();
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
    if (!categoria) {
      setError("Categoria é obrigatória.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ produto: EntradaProdutoRow }>(
        "/api/portal/casarotaria/produtos",
        {
          id: editId,
          data,
          produto,
          categoria,
          quantidade,
          unidade,
          fornecedor_cdpes_id: fornecedorId,
          destino,
          notas: notas || null,
        },
      );
      setOkMsg("Entrada de produto gravada.");
      await load();
      await onReload();
      setMode("list");
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CasarotariaCrudShell
      title="Entrada de produtos"
      count={produtos.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Data", "Produto", "Categoria", "Qtd.", "Destino"]}
          isEmpty={produtos.length === 0}
          empty="Nenhuma entrada de produto."
        >
          {produtos.map((row) => (
            <tr key={row.id}>
              <td>{fmtDate(row.data)}</td>
              <td>{row.produto}</td>
              <td>
                {PRODUTO_CATEGORIA_LABELS[row.categoria] ?? row.categoria}
              </td>
              <td>
                {row.quantidade}
                {row.unidade ? ` ${row.unidade}` : ""}
              </td>
              <td>{row.destino || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(row)}
                onDelete={() => void excluir(row)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <label className="cr-field">
              <span>Data</span>
              <PortalDateInput
                value={data}
                onChange={setData}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Produto</span>
              <input
                className="cr-input"
                value={produto}
                onChange={(e) => setProduto(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Categoria</span>
              <select
                className="cr-select"
                value={categoria}
                onChange={(e) =>
                  setCategoria(e.target.value as ProdutoCategoria | "")
                }
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {PRODUTO_CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {PRODUTO_CATEGORIA_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span>Quantidade</span>
              <input
                className="cr-input"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Unidade</span>
              <input
                className="cr-input"
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                required
                maxLength={40}
                disabled={saving}
              />
            </label>
            <div className="cr-field">
              <span>Fornecedor</span>
              <input
                className="cr-input"
                value={fornecedorQ}
                onChange={(e) => {
                  setFornecedorQ(e.target.value);
                  setFornecedorId(null);
                }}
                onKeyDown={onFornecedorKeyDown}
                placeholder="Digite parte do nome e tecle Enter para escolher"
                disabled={saving}
              />
              <SoftSeekCombo
                options={fornecedorOptions}
                open={fornecedorOpen}
                activeIndex={fornecedorActive}
                onActiveIndexChange={setFornecedorActive}
                onSelect={(opt) => {
                  setFornecedorId(Number(opt.id));
                  setFornecedorQ(opt.label);
                  setFornecedorOpen(false);
                }}
                onClose={() => setFornecedorOpen(false)}
              />
            </div>
            <label className="cr-field">
              <span>Destino</span>
              <input
                className="cr-input"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Notas</span>
              <textarea
                className="cr-textarea"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
          </div>
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

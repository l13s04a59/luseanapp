"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { DOACAO_TIPOS, type DoacaoTipo } from "@/lib/casarotaria-api";
import type { DoacaoRow } from "@/lib/casarotaria-doacao";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalDateInput } from "@/components/PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { fmtDate, fmtMoneyPlain, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaDoacoesProps = {
  doacoes: DoacaoRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function tipoLabel(t: DoacaoTipo): string {
  return t === "material" ? "Material" : "Mão de obra";
}

export function CasarotariaDoacoes({
  doacoes,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaDoacoesProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [data, setData] = useState("");
  const [tipo, setTipo] = useState<DoacaoTipo | "">("");
  const [doadorId, setDoadorId] = useState<number | null>(null);
  const [doadorQ, setDoadorQ] = useState("");
  const [doadorMatches, setDoadorMatches] = useState<PessoaLookupMatch[]>([]);
  const [doadorOpen, setDoadorOpen] = useState(false);
  const [doadorActive, setDoadorActive] = useState(0);
  const [descricao, setDescricao] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [unidade, setUnidade] = useState("");
  const [valor, setValor] = useState("");
  const [destino, setDestino] = useState("Obra do prédio");

  const doadorOptions: SoftSeekOption[] = useMemo(
    () =>
      doadorMatches.map((m) => ({
        id: m.cdpes_id,
        label: m.nome ?? `#${m.cdpes_id}`,
        detail: m.cpf ?? undefined,
      })),
    [doadorMatches],
  );

  function resetForm() {
    setEditId(null);
    setData("");
    setTipo("");
    setDoadorId(null);
    setDoadorQ("");
    setDoadorMatches([]);
    setDoadorOpen(false);
    setDescricao("");
    setQuantidade("");
    setUnidade("");
    setValor("");
    setDestino("Obra do prédio");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(d: DoacaoRow) {
    setEditId(d.id);
    setData(d.data ? String(d.data).slice(0, 10) : "");
    setTipo(d.tipo);
    setDoadorId(d.doador_cdpes_id);
    setDoadorQ(d.doador_nome ?? "");
    setDoadorMatches([]);
    setDoadorOpen(false);
    setDescricao(d.descricao);
    setQuantidade(d.quantidade ? fmtMoneyPlain(d.quantidade) : "");
    setUnidade(d.unidade ?? "");
    setValor(d.valor_estimado ? fmtMoneyPlain(d.valor_estimado) : "");
    setDestino(d.destino);
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function buscarDoador() {
    const q = doadorQ.trim();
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
    setDoadorMatches(dataRes.matches);
    setDoadorActive(0);
    setDoadorOpen(true);
    if (dataRes.matches.length === 1) {
      const m = dataRes.matches[0]!;
      setDoadorId(m.cdpes_id);
      setDoadorQ(m.nome ?? "");
      setDoadorOpen(false);
    }
  }

  function onDoadorKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !doadorOpen) {
      e.preventDefault();
      void buscarDoador().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: doadorOpen,
      options: doadorOptions,
      activeIndex: doadorActive,
      onActiveIndexChange: setDoadorActive,
      onSelect: (opt) => {
        setDoadorId(Number(opt.id));
        setDoadorQ(opt.label);
        setDoadorOpen(false);
      },
      onClose: () => setDoadorOpen(false),
    });
  }

  async function excluir(d: DoacaoRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/doacoes", {
        action: "excluir",
        id: d.id,
      });
      setOkMsg("Doação excluída (soft-delete).");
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
    if (doadorId == null || !tipo) {
      setError("Doador e tipo são obrigatórios.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ doacao: DoacaoRow }>("/api/portal/casarotaria/doacoes", {
        id: editId,
        data,
        tipo,
        doador_cdpes_id: doadorId,
        descricao,
        quantidade: quantidade || null,
        unidade: unidade || null,
        valor_estimado: valor || null,
        destino,
      });
      setOkMsg("Doação gravada.");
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
      title="Doações para a obra"
      count={doacoes.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Data", "Doação", "Tipo", "Qtd./horas", "Destino"]}
          isEmpty={doacoes.length === 0}
          empty="Nenhuma doação."
        >
          {doacoes.map((d) => (
            <tr key={d.id}>
              <td>{fmtDate(d.data)}</td>
              <td>{d.descricao}</td>
              <td>{tipoLabel(d.tipo)}</td>
              <td>
                {d.quantidade
                  ? `${d.quantidade}${d.unidade ? ` ${d.unidade}` : ""}`
                  : "—"}
              </td>
              <td>{d.destino || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(d)}
                onDelete={() => void excluir(d)}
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
              <span>Tipo</span>
              <select
                className="cr-select"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as DoacaoTipo | "")}
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {DOACAO_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {tipoLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <div className="cr-field">
              <span>Doador</span>
              <input
                className="cr-input"
                value={doadorQ}
                onChange={(e) => {
                  setDoadorQ(e.target.value);
                  setDoadorId(null);
                }}
                onKeyDown={onDoadorKeyDown}
                placeholder="Digite parte do nome e tecle Enter para escolher"
                disabled={saving}
                required={doadorId == null}
              />
              <SoftSeekCombo
                options={doadorOptions}
                open={doadorOpen}
                activeIndex={doadorActive}
                onActiveIndexChange={setDoadorActive}
                onSelect={(opt) => {
                  setDoadorId(Number(opt.id));
                  setDoadorQ(opt.label);
                  setDoadorOpen(false);
                }}
                onClose={() => setDoadorOpen(false)}
              />
            </div>
            <label className="cr-field">
              <span>Material ou serviço</span>
              <input
                className="cr-input"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
                maxLength={300}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Quantidade / horas</span>
              <input
                className="cr-input"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Unidade</span>
              <input
                className="cr-input"
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Valor estimado</span>
              <input
                className="cr-input"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Destino</span>
              <input
                className="cr-input"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                required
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

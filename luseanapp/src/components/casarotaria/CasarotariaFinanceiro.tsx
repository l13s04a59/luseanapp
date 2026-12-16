"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  CONTA_TIPOS,
  LANCAMENTO_TIPOS,
  type ContaTipo,
  type LancamentoTipo,
} from "@/lib/casarotaria-api";
import type { ContaRow } from "@/lib/casarotaria-conta";
import type { LancamentoRow } from "@/lib/casarotaria-lancamento";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalDateInput } from "@/components/PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { fmtDate, fmtMoney, fmtMoneyPlain, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaFinanceiroProps = {
  contas: ContaRow[];
  lancamentos: LancamentoRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function contaTipoLabel(t: ContaTipo): string {
  return t === "banco" ? "Conta bancária" : "Dinheiro em caixa";
}

function movimentoLabel(t: LancamentoTipo): string {
  return t === "entrada" ? "Entrada" : "Saída";
}

function ContasBlock({
  contas,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: Omit<CasarotariaFinanceiroProps, "lancamentos">) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<ContaTipo | "">("");
  const [bancoNome, setBancoNome] = useState("");
  const [saldo, setSaldo] = useState("");

  function resetForm() {
    setEditId(null);
    setNome("");
    setTipo("");
    setBancoNome("");
    setSaldo("");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(c: ContaRow) {
    setEditId(c.id);
    setNome(c.nome);
    setTipo(c.tipo);
    setBancoNome(c.banco_nome ?? "");
    setSaldo(fmtMoneyPlain(c.saldo_inicial) || c.saldo_inicial);
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function excluir(c: ContaRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/contas", {
        action: "excluir",
        id: c.id,
      });
      setOkMsg("Conta excluída (soft-delete).");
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
    if (!tipo) {
      setError("Tipo é obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ conta: ContaRow }>("/api/portal/casarotaria/contas", {
        id: editId,
        nome,
        tipo,
        banco_nome: bancoNome,
        saldo_inicial: saldo || "0",
        ativo: "t",
      });
      setOkMsg("Conta gravada.");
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
      title="Contas financeiras"
      count={contas.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Conta", "Tipo", "Banco", "Saldo inicial"]}
          isEmpty={contas.length === 0}
          empty="Nenhuma conta."
        >
          {contas.map((c) => (
            <tr key={c.id}>
              <td>{c.nome}</td>
              <td>{contaTipoLabel(c.tipo)}</td>
              <td>{c.banco_nome || "—"}</td>
              <td>{fmtMoney(c.saldo_inicial)}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(c)}
                onDelete={() => void excluir(c)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <label className="cr-field">
              <span>Nome da conta</span>
              <input
                className="cr-input"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Tipo</span>
              <select
                className="cr-select"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as ContaTipo | "")}
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {CONTA_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {contaTipoLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span>Banco</span>
              <input
                className="cr-input"
                value={bancoNome}
                onChange={(e) => setBancoNome(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Saldo inicial</span>
              <input
                className="cr-input"
                value={saldo}
                onChange={(e) => setSaldo(e.target.value)}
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

function LancamentosBlock({
  contas,
  lancamentos,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaFinanceiroProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [data, setData] = useState("");
  const [tipo, setTipo] = useState<LancamentoTipo | "">("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [contaId, setContaId] = useState<number | "">("");
  const [pessoaId, setPessoaId] = useState<number | null>(null);
  const [pessoaQ, setPessoaQ] = useState("");
  const [pessoaMatches, setPessoaMatches] = useState<PessoaLookupMatch[]>([]);
  const [pessoaOpen, setPessoaOpen] = useState(false);
  const [pessoaActive, setPessoaActive] = useState(0);
  const [origem, setOrigem] = useState("");
  const [categoria, setCategoria] = useState("");

  const pessoaOptions: SoftSeekOption[] = useMemo(
    () =>
      pessoaMatches.map((m) => ({
        id: m.cdpes_id,
        label: m.nome ?? `#${m.cdpes_id}`,
        detail: m.cpf ?? undefined,
      })),
    [pessoaMatches],
  );

  function resetForm() {
    setEditId(null);
    setData("");
    setTipo("");
    setDescricao("");
    setValor("");
    setContaId("");
    setPessoaId(null);
    setPessoaQ("");
    setPessoaMatches([]);
    setPessoaOpen(false);
    setOrigem("");
    setCategoria("");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(l: LancamentoRow) {
    setEditId(l.id);
    setData(l.data ? String(l.data).slice(0, 10) : "");
    setTipo(l.tipo);
    setDescricao(l.descricao);
    setValor(fmtMoneyPlain(l.valor) || l.valor);
    setContaId(l.conta_id);
    setPessoaId(l.tipocad === "F" ? l.cdpes_id : null);
    setPessoaQ(l.tipocad === "F" ? (l.parte_nome ?? "") : "");
    setPessoaMatches([]);
    setPessoaOpen(false);
    setOrigem(l.origem_destino ?? "");
    setCategoria(l.categoria ?? "");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function buscarPessoa() {
    const q = pessoaQ.trim();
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
    setPessoaMatches(dataRes.matches);
    setPessoaActive(0);
    setPessoaOpen(true);
    if (dataRes.matches.length === 1) {
      const m = dataRes.matches[0]!;
      setPessoaId(m.cdpes_id);
      setPessoaQ(m.nome ?? "");
      setPessoaOpen(false);
    }
  }

  function onPessoaKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !pessoaOpen) {
      e.preventDefault();
      void buscarPessoa().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: pessoaOpen,
      options: pessoaOptions,
      activeIndex: pessoaActive,
      onActiveIndexChange: setPessoaActive,
      onSelect: (opt) => {
        setPessoaId(Number(opt.id));
        setPessoaQ(opt.label);
        setPessoaOpen(false);
      },
      onClose: () => setPessoaOpen(false),
    });
  }

  async function excluir(l: LancamentoRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/lancamentos", {
        action: "excluir",
        id: l.id,
      });
      setOkMsg("Lançamento excluído (soft-delete).");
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
    if (contaId === "" || !tipo) {
      setError("Conta e movimento são obrigatórios.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ lancamento: LancamentoRow }>(
        "/api/portal/casarotaria/lancamentos",
        {
          id: editId,
          data,
          tipo,
          descricao,
          valor,
          conta_id: contaId,
          tipocad: pessoaId != null ? "F" : null,
          cdpes_id: pessoaId,
          cdemp_id: null,
          origem_destino: origem,
          categoria,
        },
      );
      setOkMsg("Lançamento gravado.");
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
      title="Lançamentos"
      count={lancamentos.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Data", "Descrição", "Tipo", "Valor", "Origem/destino"]}
          isEmpty={lancamentos.length === 0}
          empty="Nenhum lançamento."
        >
          {lancamentos.map((l) => (
            <tr key={l.id}>
              <td>{fmtDate(l.data)}</td>
              <td>{l.descricao}</td>
              <td>{movimentoLabel(l.tipo)}</td>
              <td>{fmtMoney(l.valor)}</td>
              <td>{l.origem_destino || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(l)}
                onDelete={() => void excluir(l)}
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
              <span>Movimento</span>
              <select
                className="cr-select"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as LancamentoTipo | "")}
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {LANCAMENTO_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {movimentoLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span>Descrição</span>
              <input
                className="cr-input"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Valor</span>
              <input
                className="cr-input"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Conta</span>
              <select
                className="cr-select"
                value={contaId === "" ? "" : String(contaId)}
                onChange={(e) =>
                  setContaId(e.target.value ? Number(e.target.value) : "")
                }
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <div className="cr-field">
              <span>Pessoa (opcional)</span>
              <input
                className="cr-input"
                value={pessoaQ}
                onChange={(e) => {
                  setPessoaQ(e.target.value);
                  setPessoaId(null);
                }}
                onKeyDown={onPessoaKeyDown}
                placeholder="Digite parte do nome e tecle Enter para escolher"
                disabled={saving}
              />
              <SoftSeekCombo
                options={pessoaOptions}
                open={pessoaOpen}
                activeIndex={pessoaActive}
                onActiveIndexChange={setPessoaActive}
                onSelect={(opt) => {
                  setPessoaId(Number(opt.id));
                  setPessoaQ(opt.label);
                  setPessoaOpen(false);
                }}
                onClose={() => setPessoaOpen(false)}
              />
            </div>
            <label className="cr-field">
              <span>Origem/destino</span>
              <input
                className="cr-input"
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Categoria</span>
              <input
                className="cr-input"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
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

export function CasarotariaFinanceiro(props: CasarotariaFinanceiroProps) {
  return (
    <div className="cr-financeiro-stack">
      <ContasBlock
        contas={props.contas}
        saving={props.saving}
        setSaving={props.setSaving}
        setError={props.setError}
        setOkMsg={props.setOkMsg}
        onReload={props.onReload}
      />
      <LancamentosBlock {...props} />
    </div>
  );
}

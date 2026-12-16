"use client";

import { useState, type FormEvent } from "react";
import {
  CONTA_TIPOS,
  LANCAMENTO_TIPOS,
  type ContaTipo,
  type LancamentoTipo,
} from "@/lib/casarotaria-api";
import type { ContaRow } from "@/lib/casarotaria-conta";
import type { LancamentoRow } from "@/lib/casarotaria-lancamento";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { isoToBrDate } from "@/lib/br-date";
import { PortalDateInput } from "./PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "./SoftSeekCombo";

type Modo = "idle" | "inclusao" | "alteracao" | "lista";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Falha na requisição.");
  }
  return data;
}

function fmtMoney(v: string | null | undefined): string {
  if (v == null || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type Props = {
  contas: ContaRow[];
  lancamentos: LancamentoRow[];
  liquido: string;
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function PortalCasarotariaFinanceiro({
  contas,
  lancamentos,
  liquido,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: Props) {
  return (
    <div className="portal-financeiro">
      <p className="portal-data-hint">
        Movimentação líquida:{" "}
        <strong>
          R${" "}
          {Number(liquido).toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </strong>
      </p>
      <ContasBlock
        contas={contas}
        saving={saving}
        setSaving={setSaving}
        setError={setError}
        setOkMsg={setOkMsg}
        onReload={onReload}
      />
      <LancamentosBlock
        contas={contas}
        lancamentos={lancamentos}
        saving={saving}
        setSaving={setSaving}
        setError={setError}
        setOkMsg={setOkMsg}
        onReload={onReload}
      />
    </div>
  );
}

function ContasBlock({
  contas,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: {
  contas: ContaRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
}) {
  const [by, setBy] = useState<"nome" | "id">("nome");
  const [q, setQ] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [matches, setMatches] = useState<ContaRow[]>([]);
  const [active, setActive] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<ContaTipo>("banco");
  const [bancoNome, setBancoNome] = useState("");
  const [saldo, setSaldo] = useState("0");
  const [ativo, setAtivo] = useState(true);
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setModo("idle");
    setMatches([]);
    setEditId(null);
    setNome("");
    setTipo("banco");
    setBancoNome("");
    setSaldo("0");
    setAtivo(true);
    setExcluir(false);
  }

  function fill(c: ContaRow) {
    setEditId(c.id);
    setNome(c.nome);
    setTipo(c.tipo);
    setBancoNome(c.banco_nome ?? "");
    setSaldo(fmtMoney(c.saldo_inicial) || c.saldo_inicial);
    setAtivo(c.ativo === "t");
    setModo("alteracao");
    setMatches([]);
    setExcluir(false);
    setQ(by === "id" ? String(c.id) : c.nome);
  }

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const data = await postJson<{ modo: Modo; matches: ContaRow[] }>(
        "/api/portal/casarotaria/contas/lookup",
        { by, q },
      );
      setMatches(data.matches);
      setActive(0);
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Conta encontrada — modo Alteração.");
      } else if (data.modo === "inclusao") {
        setModo("inclusao");
        setEditId(null);
        setNome(by === "nome" ? q : "");
        setTipo("banco");
        setBancoNome("");
        setSaldo("0");
        setAtivo(true);
        setExcluir(false);
        setOkMsg("Não encontrada — modo Inclusão.");
      } else {
        setModo("lista");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/contas", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Conta excluída (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ conta: ContaRow }>(
        "/api/portal/casarotaria/contas",
        {
          id: editId,
          nome,
          tipo,
          banco_nome: bancoNome,
          saldo_inicial: saldo,
          ativo: ativo ? "t" : "f",
        },
      );
      fill(data.conta);
      setOkMsg("Conta gravada.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const options: SoftSeekOption[] = matches.map((m) => ({
    id: m.id,
    label: m.nome,
    detail: m.tipo,
  }));

  return (
    <section className="portal-manut">
      <h3 className="portal-data-subtitle">Contas financeiras</h3>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Buscar por</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as "nome" | "id")}
          >
            <option value="nome">Nome</option>
            <option value="id">Id</option>
          </select>
        </label>
        <label className="portal-login-field">
          <span>Chave</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) =>
              softSeekKeyDown(e, {
                open: modo === "lista",
                options,
                activeIndex: active,
                onActiveIndexChange: setActive,
                onSelect: (opt) => {
                  const row = matches.find((m) => m.id === opt.id);
                  if (row) fill(row);
                },
                onClose: () => setModo(editId ? "alteracao" : "idle"),
              })
            }
          />
        </label>
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar
        </button>
      </form>
      <SoftSeekCombo
        options={options}
        open={modo === "lista"}
        activeIndex={active}
        onActiveIndexChange={setActive}
        onSelect={(opt) => {
          const row = matches.find((m) => m.id === opt.id);
          if (row) fill(row);
        }}
        onClose={() => setModo(editId ? "alteracao" : "idle")}
      />
      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h4 className="portal-data-hint">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h4>
          <div className="portal-form-grid">
            <label className="portal-login-field">
              <span>Nome</span>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                maxLength={120}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Tipo</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as ContaTipo)}
                disabled={saving}
              >
                {CONTA_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t === "banco" ? "Conta bancária" : "Dinheiro em caixa"}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field">
              <span>Banco</span>
              <input
                value={bancoNome}
                onChange={(e) => setBancoNome(e.target.value)}
                maxLength={120}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Saldo inicial</span>
              <input
                value={saldo}
                onChange={(e) => setSaldo(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  disabled={saving}
                />{" "}
                Conta ativa
              </span>
            </label>
            {modo === "alteracao" ? (
              <label className="portal-login-field">
                <span>
                  <input
                    type="checkbox"
                    checked={excluir}
                    onChange={(e) => setExcluir(e.target.checked)}
                    disabled={saving}
                  />{" "}
                  Quer Excluir?
                </span>
              </label>
            ) : null}
          </div>
          <div className="portal-manut-actions">
            <button type="submit" className="portal-btn" disabled={saving}>
              {excluir ? "Excluir" : "Gravar"}
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={limpar}
              disabled={saving}
            >
              Limpar / Nova
            </button>
          </div>
        </form>
      ) : null}
      <ul className="portal-crud-list" role="list">
        {contas.map((c) => (
          <li key={c.id}>
            <div>
              <strong>{c.nome}</strong>
              <span className="portal-crud-meta">
                {c.tipo}
                {c.banco_nome ? ` · ${c.banco_nome}` : ""} · saldo{" "}
                {fmtMoney(c.saldo_inicial)}
              </span>
            </div>
            <button
              type="button"
              className="portal-linkish"
              onClick={() => fill(c)}
            >
              Selecionar
            </button>
          </li>
        ))}
      </ul>
      {contas.length === 0 ? (
        <p className="portal-data-hint">Nenhuma conta cadastrada.</p>
      ) : null}
    </section>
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
}: {
  contas: ContaRow[];
  lancamentos: LancamentoRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
}) {
  const [by, setBy] = useState<"descricao" | "id">("descricao");
  const [q, setQ] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [matches, setMatches] = useState<LancamentoRow[]>([]);
  const [active, setActive] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [data, setData] = useState("");
  const [tipo, setTipo] = useState<LancamentoTipo>("entrada");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [contaId, setContaId] = useState<number | "">("");
  const [tipocad, setTipocad] = useState<"" | "F" | "J">("");
  const [parteQ, setParteQ] = useState("");
  const [cdpesId, setCdpesId] = useState<number | null>(null);
  const [cdempId, setCdempId] = useState<number | null>(null);
  const [parteOpen, setParteOpen] = useState(false);
  const [parteMatches, setParteMatches] = useState<PessoaLookupMatch[]>([]);
  const [parteActive, setParteActive] = useState(0);
  const [origem, setOrigem] = useState("");
  const [categoria, setCategoria] = useState("");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setModo("idle");
    setMatches([]);
    setEditId(null);
    setData("");
    setTipo("entrada");
    setDescricao("");
    setValor("");
    setContaId("");
    setTipocad("");
    setParteQ("");
    setCdpesId(null);
    setCdempId(null);
    setParteOpen(false);
    setOrigem("");
    setCategoria("");
    setExcluir(false);
  }

  function fill(l: LancamentoRow) {
    setEditId(l.id);
    setData(l.data ? String(l.data).slice(0, 10) : "");
    setTipo(l.tipo);
    setDescricao(l.descricao);
    setValor(fmtMoney(l.valor) || l.valor);
    setContaId(l.conta_id);
    setTipocad(l.tipocad ?? "");
    setCdpesId(l.cdpes_id);
    setCdempId(l.cdemp_id);
    setParteQ(l.parte_nome ?? "");
    setOrigem(l.origem_destino);
    setCategoria(l.categoria ?? "");
    setModo("alteracao");
    setMatches([]);
    setExcluir(false);
    setQ(by === "id" ? String(l.id) : l.descricao);
  }

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const dataRes = await postJson<{
        modo: Modo;
        matches: LancamentoRow[];
      }>("/api/portal/casarotaria/lancamentos/lookup", { by, q });
      setMatches(dataRes.matches);
      setActive(0);
      if (dataRes.modo === "alteracao" && dataRes.matches[0]) {
        fill(dataRes.matches[0]);
        setOkMsg("Lançamento encontrado — modo Alteração.");
      } else if (dataRes.modo === "inclusao") {
        setModo("inclusao");
        setEditId(null);
        setDescricao(by === "descricao" ? q : "");
        setExcluir(false);
        setOkMsg("Não encontrado — modo Inclusão.");
      } else {
        setModo("lista");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function buscarParte() {
    const query = parteQ.trim();
    if (!query || tipocad === "") return;
    if (tipocad === "F") {
      const byDoc =
        query.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
      const dataRes = await postJson<{ matches: PessoaLookupMatch[] }>(
        "/api/portal/pessoas/lookup",
        {
          by: byDoc,
          q: byDoc === "cpf" ? query.replace(/\D/g, "") : query,
        },
      );
      setParteMatches(dataRes.matches);
      setParteActive(0);
      setParteOpen(true);
      if (dataRes.matches.length === 1) {
        const m = dataRes.matches[0]!;
        setCdpesId(m.cdpes_id);
        setCdempId(null);
        setParteQ(m.nome ?? "");
        setParteOpen(false);
      }
      return;
    }
    const byDoc =
      query.replace(/\D/g, "").length === 14 ? "cnpj" : "nome_fantasia";
    const dataRes = await postJson<{
      matches: {
        cdemp_id: number;
        razao_social: string;
        nome_fantasia: string | null;
        cnpj: string;
      }[];
    }>("/api/portal/empresas/lookup", {
      by: byDoc,
      q: byDoc === "cnpj" ? query.replace(/\D/g, "") : query,
    });
    setParteMatches(
      dataRes.matches.map((m) => ({
        cdpes_id: m.cdemp_id,
        nome: m.nome_fantasia || m.razao_social,
        cpf: m.cnpj,
      })) as PessoaLookupMatch[],
    );
    setParteActive(0);
    setParteOpen(true);
    if (dataRes.matches.length === 1) {
      const m = dataRes.matches[0]!;
      setCdempId(m.cdemp_id);
      setCdpesId(null);
      setParteQ(m.nome_fantasia || m.razao_social);
      setParteOpen(false);
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (contaId === "") {
      setError("Conta é obrigatória.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/lancamentos", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Lançamento excluído (soft-delete).");
        await onReload();
        return;
      }
      const dataRes = await postJson<{ lancamento: LancamentoRow }>(
        "/api/portal/casarotaria/lancamentos",
        {
          id: editId,
          data,
          tipo,
          descricao,
          valor,
          conta_id: contaId,
          tipocad: tipocad || null,
          cdpes_id: tipocad === "F" ? cdpesId : null,
          cdemp_id: tipocad === "J" ? cdempId : null,
          origem_destino: origem,
          categoria,
        },
      );
      fill(dataRes.lancamento);
      setOkMsg("Lançamento gravado.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const options: SoftSeekOption[] = matches.map((m) => ({
    id: m.id,
    label: m.descricao,
    detail: `${isoToBrDate(m.data) || m.data} · ${m.tipo} · ${fmtMoney(m.valor)}`,
  }));

  const parteOptions: SoftSeekOption[] = parteMatches.map((m) => ({
    id: m.cdpes_id,
    label: m.nome ?? `#${m.cdpes_id}`,
    detail: m.cpf ?? undefined,
  }));

  return (
    <section className="portal-manut" style={{ marginTop: "1.5rem" }}>
      <h3 className="portal-data-subtitle">Lançamentos</h3>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Buscar por</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as "descricao" | "id")}
          >
            <option value="descricao">Descrição</option>
            <option value="id">Id</option>
          </select>
        </label>
        <label className="portal-login-field">
          <span>Chave</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) =>
              softSeekKeyDown(e, {
                open: modo === "lista",
                options,
                activeIndex: active,
                onActiveIndexChange: setActive,
                onSelect: (opt) => {
                  const row = matches.find((m) => m.id === opt.id);
                  if (row) fill(row);
                },
                onClose: () => setModo(editId ? "alteracao" : "idle"),
              })
            }
          />
        </label>
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar
        </button>
      </form>
      <SoftSeekCombo
        options={options}
        open={modo === "lista"}
        activeIndex={active}
        onActiveIndexChange={setActive}
        onSelect={(opt) => {
          const row = matches.find((m) => m.id === opt.id);
          if (row) fill(row);
        }}
        onClose={() => setModo(editId ? "alteracao" : "idle")}
      />
      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h4 className="portal-data-hint">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h4>
          <div className="portal-form-grid">
            <label className="portal-login-field">
              <span>Data</span>
              <PortalDateInput
                value={data}
                onChange={setData}
                required
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Movimento</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as LancamentoTipo)}
                disabled={saving}
              >
                {LANCAMENTO_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t === "entrada" ? "Entrada" : "Saída"}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Descrição</span>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
                maxLength={300}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Valor</span>
              <input
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Conta / Caixa</span>
              <select
                value={contaId === "" ? "" : String(contaId)}
                onChange={(e) =>
                  setContaId(e.target.value ? Number(e.target.value) : "")
                }
                required
                disabled={saving}
              >
                <option value="">—</option>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field">
              <span>Pessoa / Empresa (opcional)</span>
              <select
                value={tipocad}
                onChange={(e) => {
                  setTipocad(e.target.value as "" | "F" | "J");
                  setCdpesId(null);
                  setCdempId(null);
                  setParteQ("");
                }}
                disabled={saving}
              >
                <option value="">—</option>
                <option value="F">Pessoa (F)</option>
                <option value="J">Empresa (J)</option>
              </select>
            </label>
            {tipocad ? (
              <>
                <label className="portal-login-field">
                  <span>Buscar {tipocad === "F" ? "pessoa" : "empresa"}</span>
                  <input
                    value={parteQ}
                    onChange={(e) => setParteQ(e.target.value)}
                    disabled={saving}
                    onKeyDown={(e) =>
                      softSeekKeyDown(e, {
                        open: parteOpen,
                        options: parteOptions,
                        activeIndex: parteActive,
                        onActiveIndexChange: setParteActive,
                        onSelect: (opt) => {
                          if (tipocad === "F") {
                            setCdpesId(Number(opt.id));
                            setCdempId(null);
                          } else {
                            setCdempId(Number(opt.id));
                            setCdpesId(null);
                          }
                          setParteQ(opt.label);
                          setParteOpen(false);
                        },
                        onClose: () => setParteOpen(false),
                      })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={saving}
                  onClick={() =>
                    void buscarParte().catch((err) =>
                      setError(String(err.message ?? err)),
                    )
                  }
                >
                  Buscar cadastro
                </button>
                <SoftSeekCombo
                  options={parteOptions}
                  open={parteOpen}
                  activeIndex={parteActive}
                  onActiveIndexChange={setParteActive}
                  onSelect={(opt) => {
                    if (tipocad === "F") {
                      setCdpesId(Number(opt.id));
                      setCdempId(null);
                    } else {
                      setCdempId(Number(opt.id));
                      setCdpesId(null);
                    }
                    setParteQ(opt.label);
                    setParteOpen(false);
                  }}
                  onClose={() => setParteOpen(false)}
                />
              </>
            ) : null}
            <label className="portal-login-field portal-span-2">
              <span>Origem / destino</span>
              <input
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Categoria</span>
              <input
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                maxLength={80}
                disabled={saving}
              />
            </label>
            {modo === "alteracao" ? (
              <label className="portal-login-field">
                <span>
                  <input
                    type="checkbox"
                    checked={excluir}
                    onChange={(e) => setExcluir(e.target.checked)}
                    disabled={saving}
                  />{" "}
                  Quer Excluir?
                </span>
              </label>
            ) : null}
          </div>
          <div className="portal-manut-actions">
            <button type="submit" className="portal-btn" disabled={saving}>
              {excluir ? "Excluir" : "Gravar"}
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={limpar}
              disabled={saving}
            >
              Limpar / Nova
            </button>
          </div>
        </form>
      ) : null}
      <ul className="portal-crud-list" role="list">
        {lancamentos.map((l) => (
          <li key={l.id}>
            <div>
              <strong>{l.descricao}</strong>
              <span className="portal-crud-meta">
                {isoToBrDate(l.data) || l.data} · {l.tipo} · R$ {fmtMoney(l.valor)} ·{" "}
                {l.conta_nome} · {l.origem_destino}
              </span>
            </div>
            <button
              type="button"
              className="portal-linkish"
              onClick={() => fill(l)}
            >
              Selecionar
            </button>
          </li>
        ))}
      </ul>
      {lancamentos.length === 0 ? (
        <p className="portal-data-hint">Nenhum lançamento.</p>
      ) : null}
    </section>
  );
}

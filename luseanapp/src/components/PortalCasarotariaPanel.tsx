"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AGENDA_STATUS,
  CARGOS,
  FAMILIAR_TIPOS,
  type AgendaStatus,
  type Cargo,
  type FamiliarTipo,
} from "@/lib/casarotaria-api";
import type { AgendaRow } from "@/lib/casarotaria-agenda";
import type { AssociadoRow } from "@/lib/casarotaria-associado";
import type { ClubeRow } from "@/lib/casarotaria-clube";
import type { ContaRow } from "@/lib/casarotaria-conta";
import type { DoacaoRow } from "@/lib/casarotaria-doacao";
import type { FamiliarRow } from "@/lib/casarotaria-familiar";
import type { InfobancRow } from "@/lib/casarotaria-infobanc";
import type { LancamentoRow } from "@/lib/casarotaria-lancamento";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalCadastroPanel } from "./PortalCadastroPanel";
import { PortalCasarotariaDoacoes } from "./PortalCasarotariaDoacoes";
import { PortalCasarotariaFinanceiro } from "./PortalCasarotariaFinanceiro";
import { PortalDateInput } from "./PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "./SoftSeekCombo";

type Tab =
  | "cadastro"
  | "clubes"
  | "associados"
  | "familiares"
  | "agenda"
  | "financeiro"
  | "doacoes"
  | "infobanc";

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

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PortalCasarotariaPanel() {
  const [tab, setTab] = useState<Tab>("cadastro");
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [clubes, setClubes] = useState<ClubeRow[]>([]);
  const [associados, setAssociados] = useState<AssociadoRow[]>([]);
  const [familiares, setFamiliares] = useState<FamiliarRow[]>([]);
  const [infobanc, setInfobanc] = useState<InfobancRow[]>([]);
  const [agenda, setAgenda] = useState<AgendaRow[]>([]);
  const [contas, setContas] = useState<ContaRow[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoRow[]>([]);
  const [liquido, setLiquido] = useState("0");
  const [doacoes, setDoacoes] = useState<DoacaoRow[]>([]);

  const clearMsgs = () => {
    setError(null);
    setOkMsg(null);
  };

  const loadDomain = useCallback(async () => {
    try {
      const [c, a, f, i, g, ct, ln, doa] = await Promise.all([
        fetch("/api/portal/casarotaria/clubes", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/associados", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/familiares", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/infobanc", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/agenda", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/contas", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/lancamentos", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/doacoes", { cache: "no-store" }),
      ]);
      const cj = (await c.json()) as { ok?: boolean; clubes?: ClubeRow[]; error?: string };
      const aj = (await a.json()) as {
        ok?: boolean;
        associados?: AssociadoRow[];
        error?: string;
      };
      const fj = (await f.json()) as {
        ok?: boolean;
        familiares?: FamiliarRow[];
        error?: string;
      };
      const ij = (await i.json()) as {
        ok?: boolean;
        registros?: InfobancRow[];
        error?: string;
      };
      const gj = (await g.json()) as {
        ok?: boolean;
        agenda?: AgendaRow[];
        error?: string;
      };
      const ctj = (await ct.json()) as {
        ok?: boolean;
        contas?: ContaRow[];
        error?: string;
      };
      const lnj = (await ln.json()) as {
        ok?: boolean;
        lancamentos?: LancamentoRow[];
        liquido?: string;
        error?: string;
      };
      const doj = (await doa.json()) as {
        ok?: boolean;
        doacoes?: DoacaoRow[];
        error?: string;
      };
      if (!c.ok || !cj.ok) throw new Error(cj.error || "Falha ao carregar clubes.");
      if (!a.ok || !aj.ok)
        throw new Error(aj.error || "Falha ao carregar associados.");
      if (!f.ok || !fj.ok)
        throw new Error(fj.error || "Falha ao carregar familiares.");
      if (!i.ok || !ij.ok)
        throw new Error(ij.error || "Falha ao carregar dados bancários.");
      if (!g.ok || !gj.ok) throw new Error(gj.error || "Falha ao carregar agenda.");
      if (!ct.ok || !ctj.ok)
        throw new Error(ctj.error || "Falha ao carregar contas.");
      if (!ln.ok || !lnj.ok)
        throw new Error(lnj.error || "Falha ao carregar lançamentos.");
      if (!doa.ok || !doj.ok)
        throw new Error(doj.error || "Falha ao carregar doações.");
      setClubes(cj.clubes ?? []);
      setAssociados(aj.associados ?? []);
      setFamiliares(fj.familiares ?? []);
      setInfobanc(ij.registros ?? []);
      setAgenda(gj.agenda ?? []);
      setContas(ctj.contas ?? []);
      setLancamentos(lnj.lancamentos ?? []);
      setLiquido(lnj.liquido ?? "0");
      setDoacoes(doj.doacoes ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    if (tab !== "cadastro") void loadDomain();
  }, [tab, loadDomain]);

  const cadastroTabs: { id: Tab; label: string }[] = [
    { id: "cadastro", label: "Pessoas / Empresas" },
    { id: "clubes", label: "Clubes" },
    { id: "associados", label: "Associados" },
    { id: "familiares", label: "Familiares" },
    { id: "agenda", label: "Agenda" },
  ];

  const movimentosTabs: { id: Tab; label: string }[] = [
    { id: "financeiro", label: "Financeiro" },
    { id: "doacoes", label: "Doações" },
    { id: "infobanc", label: "Dados Bancários" },
  ];

  function renderTabButton(t: { id: Tab; label: string }) {
    return (
      <button
        key={t.id}
        type="button"
        role="tab"
        aria-selected={tab === t.id}
        className={`portal-tab${tab === t.id ? " is-active" : ""}`}
        onClick={() => {
          setTab(t.id);
          clearMsgs();
        }}
      >
        {t.label}
      </button>
    );
  }

  return (
    <div className="portal-data portal-casarotaria">
      <h2 className="portal-data-title portal-brand-row portal-brand-row-sm">
        <img
          src="/casarotaria/rotary-icon.jpg"
          alt=""
          width={28}
          height={28}
          className="portal-brand-icon portal-brand-icon-sm"
        />
        Casa Rotária — manutenção
      </h2>
      <p className="portal-data-hint">
        Padrão chave → Inclusão/Alteração · soft-delete · softseek. Sexo M|F.
      </p>

      <div className="portal-menu-groups">
        <div className="portal-menu-group" role="group" aria-label="Cadastros">
          <p className="portal-menu-group-label">Cadastros</p>
          <div className="portal-tabs" role="tablist">
            {cadastroTabs.map(renderTabButton)}
          </div>
        </div>
        <div className="portal-menu-group" role="group" aria-label="Movimentos">
          <p className="portal-menu-group-label">Movimentos</p>
          <div className="portal-tabs" role="tablist">
            {movimentosTabs.map(renderTabButton)}
          </div>
        </div>
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-ok-text">{okMsg}</p> : null}

      {tab === "cadastro" ? (
        <PortalCadastroPanel
          schema="casarotaria"
          schemaLabel="CASA ROTÁRIA"
          sexoOptions={["M", "F"]}
        />
      ) : null}

      {tab === "clubes" ? (
        <ClubesSection
          clubes={clubes}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "associados" ? (
        <AssociadosSection
          clubes={clubes}
          associados={associados}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "familiares" ? (
        <FamiliaresSection
          associados={associados}
          familiares={familiares}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "agenda" ? (
        <AgendaSection
          clubes={clubes}
          agenda={agenda}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "financeiro" ? (
        <PortalCasarotariaFinanceiro
          contas={contas}
          lancamentos={lancamentos}
          liquido={liquido}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "doacoes" ? (
        <PortalCasarotariaDoacoes
          doacoes={doacoes}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}

      {tab === "infobanc" ? (
        <InfobancSection
          registros={infobanc}
          saving={saving}
          setSaving={setSaving}
          setError={setError}
          setOkMsg={setOkMsg}
          onReload={loadDomain}
        />
      ) : null}
    </div>
  );
}

type SectionProps = {
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function ClubesSection({
  clubes,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: SectionProps & { clubes: ClubeRow[] }) {
  const [by, setBy] = useState<"sigla" | "nome">("sigla");
  const [q, setQ] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [matches, setMatches] = useState<ClubeRow[]>([]);
  const [active, setActive] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [sigla, setSigla] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setModo("idle");
    setMatches([]);
    setEditId(null);
    setNome("");
    setSigla("");
    setAtivo(true);
    setExcluir(false);
    setError(null);
    setOkMsg(null);
  }

  function fill(c: ClubeRow) {
    setEditId(c.id);
    setNome(c.nome);
    setSigla(c.sigla ?? "");
    setAtivo(c.ativo === "t");
    setModo("alteracao");
    setMatches([]);
    setExcluir(false);
    setQ(by === "sigla" ? c.sigla ?? c.nome : c.nome);
  }

  async function buscar(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    setOkMsg(null);
    try {
      const data = await postJson<{
        modo: Modo;
        matches: ClubeRow[];
      }>("/api/portal/casarotaria/clubes/lookup", { by, q });
      setMatches(data.matches);
      setActive(0);
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Clube encontrado — modo Alteração.");
      } else if (data.modo === "inclusao") {
        setModo("inclusao");
        setEditId(null);
        setNome(by === "nome" ? q : "");
        setSigla(by === "sigla" ? q : "");
        setAtivo(true);
        setExcluir(false);
        setOkMsg("Não encontrado — modo Inclusão.");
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
        await postJson("/api/portal/casarotaria/clubes", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Clube excluído (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ clube: ClubeRow }>(
        "/api/portal/casarotaria/clubes",
        { id: editId, nome, sigla, ativo: ativo ? "t" : "f" },
      );
      fill(data.clube);
      setOkMsg("Clube gravado.");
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
    detail: m.sigla ?? undefined,
  }));

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Buscar por</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as "sigla" | "nome")}
          >
            <option value="sigla">Sigla</option>
            <option value="nome">Nome</option>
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
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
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
              <span>Sigla</span>
              <input
                value={sigla}
                onChange={(e) => setSigla(e.target.value)}
                maxLength={16}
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
                Clube ativo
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
              disabled={saving}
              onClick={limpar}
            >
              Limpar / Nova
            </button>
          </div>
        </form>
      ) : null}

      <h3 className="portal-data-subtitle">Clubes ativos</h3>
      {clubes.length === 0 ? (
        <p className="portal-data-hint">Nenhum clube cadastrado.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {clubes.map((c) => (
            <li key={c.id}>
              <div>
                <strong>{c.nome}</strong>
                <span className="portal-crud-meta">
                  #{c.id}
                  {c.sigla ? ` · ${c.sigla}` : ""}
                  {c.ativo === "f" ? " · inativo" : ""}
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
      )}
    </div>
  );
}

function AssociadosSection({
  clubes,
  associados,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: SectionProps & { clubes: ClubeRow[]; associados: AssociadoRow[] }) {
  const [pessoaQ, setPessoaQ] = useState("");
  const [pessoaMatches, setPessoaMatches] = useState<PessoaLookupMatch[]>([]);
  const [pessoaActive, setPessoaActive] = useState(0);
  const [pessoaOpen, setPessoaOpen] = useState(false);
  const [cdpesId, setCdpesId] = useState<number | null>(null);
  const [pessoaLabel, setPessoaLabel] = useState("");
  const [clubeId, setClubeId] = useState<number | "">("");
  const [modo, setModo] = useState<Modo>("idle");
  const [editId, setEditId] = useState<number | null>(null);
  const [cargo, setCargo] = useState<Cargo>("Sem Cargo");
  const [dtposse, setDtposse] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [observacoes, setObservacoes] = useState("");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setPessoaQ("");
    setPessoaMatches([]);
    setPessoaOpen(false);
    setCdpesId(null);
    setPessoaLabel("");
    setClubeId("");
    setModo("idle");
    setEditId(null);
    setCargo("Sem Cargo");
    setDtposse("");
    setAtivo(true);
    setObservacoes("");
    setExcluir(false);
    setError(null);
    setOkMsg(null);
  }

  function fill(a: AssociadoRow) {
    setEditId(a.id);
    setCdpesId(a.cdpes_id);
    setPessoaLabel(
      `${a.pessoa_nome ?? "—"} · CPF ${a.pessoa_cpf ?? "—"}`,
    );
    setPessoaQ(a.pessoa_nome ?? "");
    setClubeId(a.clube_id);
    setCargo(a.cargo);
    setDtposse(a.dtposse ? String(a.dtposse).slice(0, 10) : "");
    setAtivo(a.ativo === "t");
    setObservacoes(a.observacoes ?? "");
    setModo("alteracao");
    setExcluir(false);
    setPessoaOpen(false);
  }

  async function buscarPessoa() {
    setError(null);
    const q = pessoaQ.trim();
    if (!q) {
      setError("Informe nome ou CPF da pessoa.");
      return;
    }
    const by = /^\d{11}$/.test(q.replace(/\D/g, "")) && q.replace(/\D/g, "").length === 11
      ? "cpf"
      : "nome";
    const data = await postJson<{
      matches: PessoaLookupMatch[];
      modo: string;
    }>("/api/portal/pessoas/lookup", {
      by: by === "cpf" ? "cpf" : "nome",
      q: by === "cpf" ? q.replace(/\D/g, "") : q,
    });
    setPessoaMatches(data.matches);
    setPessoaActive(0);
    setPessoaOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setCdpesId(m.cdpes_id);
      setPessoaLabel(`${m.nome ?? "—"} · CPF ${m.cpf ?? "—"}`);
      setPessoaQ(m.nome ?? "");
      setPessoaOpen(false);
    }
  }

  async function buscarChave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setOkMsg(null);
    if (cdpesId == null || clubeId === "") {
      setError("Selecione a pessoa e o clube (chave).");
      return;
    }
    try {
      const data = await postJson<{
        modo: Modo;
        matches: AssociadoRow[];
      }>("/api/portal/casarotaria/associados/lookup", {
        by: "chave",
        cdpes_id: cdpesId,
        clube_id: clubeId,
      });
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Associado encontrado — modo Alteração.");
      } else {
        setModo("inclusao");
        setEditId(null);
        setCargo("Sem Cargo");
        setDtposse("");
        setAtivo(true);
        setObservacoes("");
        setExcluir(false);
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (cdpesId == null || clubeId === "") {
      setError("Pessoa e clube são obrigatórios.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/associados", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Associado excluído (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ associado: AssociadoRow }>(
        "/api/portal/casarotaria/associados",
        {
          id: editId,
          cdpes_id: cdpesId,
          clube_id: clubeId,
          cargo,
          dtposse: cargo === "Sem Cargo" ? null : dtposse || null,
          ativo: ativo ? "t" : "f",
          observacoes,
        },
      );
      fill(data.associado);
      setOkMsg("Associado gravado.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const pessoaOptions: SoftSeekOption[] = pessoaMatches.map((m) => ({
    id: m.cdpes_id,
    label: m.nome ?? `(#${m.cdpes_id})`,
    detail: m.cpf ?? undefined,
  }));

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscarChave}>
        <label className="portal-login-field portal-span-2">
          <span>Pessoa (cadastro casarotaria)</span>
          <input
            value={pessoaQ}
            onChange={(e) => setPessoaQ(e.target.value)}
            placeholder="Nome ou CPF"
            onKeyDown={(e) =>
              softSeekKeyDown(e, {
                open: pessoaOpen,
                options: pessoaOptions,
                activeIndex: pessoaActive,
                onActiveIndexChange: setPessoaActive,
                onSelect: (opt) => {
                  const m = pessoaMatches.find((x) => x.cdpes_id === opt.id);
                  if (!m) return;
                  setCdpesId(m.cdpes_id);
                  setPessoaLabel(`${m.nome ?? "—"} · CPF ${m.cpf ?? "—"}`);
                  setPessoaQ(m.nome ?? "");
                  setPessoaOpen(false);
                },
                onClose: () => setPessoaOpen(false),
              })
            }
          />
        </label>
        <button
          type="button"
          className="portal-btn portal-btn-secondary"
          onClick={() => void buscarPessoa().catch((err) => setError(String(err.message ?? err)))}
          disabled={saving}
        >
          Buscar pessoa
        </button>
        <SoftSeekCombo
          options={pessoaOptions}
          open={pessoaOpen}
          activeIndex={pessoaActive}
          onActiveIndexChange={setPessoaActive}
          onSelect={(opt) => {
            const m = pessoaMatches.find((x) => x.cdpes_id === opt.id);
            if (!m) return;
            setCdpesId(m.cdpes_id);
            setPessoaLabel(`${m.nome ?? "—"} · CPF ${m.cpf ?? "—"}`);
            setPessoaQ(m.nome ?? "");
            setPessoaOpen(false);
          }}
          onClose={() => setPessoaOpen(false)}
        />
        {cdpesId != null ? (
          <p className="portal-data-hint">Selecionado: {pessoaLabel}</p>
        ) : null}
        <label className="portal-login-field">
          <span>Clube</span>
          <select
            value={clubeId === "" ? "" : String(clubeId)}
            onChange={(e) =>
              setClubeId(e.target.value ? Number(e.target.value) : "")
            }
            required
          >
            <option value="">—</option>
            {clubes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
                {c.sigla ? ` (${c.sigla})` : ""}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar chave
        </button>
      </form>

      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
          <div className="portal-form-grid">
            <label className="portal-login-field">
              <span>Cargo</span>
              <select
                value={cargo}
                onChange={(e) => setCargo(e.target.value as Cargo)}
                disabled={saving}
              >
                {CARGOS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {cargo !== "Sem Cargo" ? (
              <label className="portal-login-field">
                <span>Data de posse</span>
                <PortalDateInput
                  value={dtposse}
                  onChange={setDtposse}
                  disabled={saving}
                />
              </label>
            ) : null}
            <label className="portal-login-field">
              <span>
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  disabled={saving}
                />{" "}
                Associado ativo
              </span>
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Observações</span>
              <textarea
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                rows={3}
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

      <h3 className="portal-data-subtitle">Associados</h3>
      {associados.length === 0 ? (
        <p className="portal-data-hint">Nenhum associado.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {associados.map((a) => (
            <li key={a.id}>
              <div>
                <strong>{a.pessoa_nome}</strong>
                <span className="portal-crud-meta">
                  {a.cargo} · {a.clube_nome}
                  {a.ativo === "f" ? " · inativo" : ""}
                </span>
              </div>
              <button
                type="button"
                className="portal-linkish"
                onClick={() => fill(a)}
              >
                Selecionar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FamiliaresSection({
  associados,
  familiares,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: SectionProps & { associados: AssociadoRow[]; familiares: FamiliarRow[] }) {
  const [associadoId, setAssociadoId] = useState<number | "">("");
  const [tipo, setTipo] = useState<FamiliarTipo>("Filho");
  const [ordem, setOrdem] = useState("1");
  const [modo, setModo] = useState<Modo>("idle");
  const [editId, setEditId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [sexo, setSexo] = useState("");
  const [dtnasc, setDtnasc] = useState("");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setAssociadoId("");
    setTipo("Filho");
    setOrdem("1");
    setModo("idle");
    setEditId(null);
    setNome("");
    setSexo("");
    setDtnasc("");
    setExcluir(false);
    setError(null);
    setOkMsg(null);
  }

  function fill(f: FamiliarRow) {
    setEditId(f.id);
    setAssociadoId(f.associado_id);
    setTipo(f.tipo);
    setOrdem(String(f.ordem));
    setNome(f.nome);
    setSexo(f.sexo ?? "");
    setDtnasc(f.dtnasc ? String(f.dtnasc).slice(0, 10) : "");
    setModo("alteracao");
    setExcluir(false);
  }

  async function buscar(e: FormEvent) {
    e.preventDefault();
    if (associadoId === "") {
      setError("Selecione o associado.");
      return;
    }
    setError(null);
    try {
      const data = await postJson<{
        modo: Modo;
        matches: FamiliarRow[];
        suggested_ordem?: number;
      }>("/api/portal/casarotaria/familiares/lookup", {
        associado_id: associadoId,
        tipo,
        ordem: ordem || undefined,
      });
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Familiar encontrado — modo Alteração.");
      } else {
        setModo("inclusao");
        setEditId(null);
        setNome("");
        setSexo("");
        setDtnasc("");
        setExcluir(false);
        if (data.suggested_ordem != null) setOrdem(String(data.suggested_ordem));
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (associadoId === "") {
      setError("Associado obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/familiares", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Familiar excluído (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ familiar: FamiliarRow }>(
        "/api/portal/casarotaria/familiares",
        {
          id: editId,
          associado_id: associadoId,
          tipo,
          ordem,
          nome,
          sexo: sexo || null,
          dtnasc: dtnasc || null,
        },
      );
      fill(data.familiar);
      setOkMsg("Familiar gravado.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Associado</span>
          <select
            value={associadoId === "" ? "" : String(associadoId)}
            onChange={(e) =>
              setAssociadoId(e.target.value ? Number(e.target.value) : "")
            }
          >
            <option value="">—</option>
            {associados.map((a) => (
              <option key={a.id} value={a.id}>
                {a.pessoa_nome} · {a.clube_sigla || a.clube_nome}
              </option>
            ))}
          </select>
        </label>
        <label className="portal-login-field">
          <span>Tipo</span>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as FamiliarTipo)}
          >
            {FAMILIAR_TIPOS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="portal-login-field">
          <span>Ordem</span>
          <input
            value={ordem}
            onChange={(e) => setOrdem(e.target.value)}
            inputMode="numeric"
            placeholder="vazio = sugere próxima"
          />
        </label>
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar
        </button>
      </form>

      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
          <div className="portal-form-grid">
            <label className="portal-login-field">
              <span>Nome</span>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                maxLength={150}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Sexo</span>
              <select
                value={sexo}
                onChange={(e) => setSexo(e.target.value)}
                disabled={saving}
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </label>
            <label className="portal-login-field">
              <span>Nascimento</span>
              <PortalDateInput
                value={dtnasc}
                onChange={setDtnasc}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Ordem</span>
              <input
                value={ordem}
                onChange={(e) => setOrdem(e.target.value)}
                required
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

      <h3 className="portal-data-subtitle">Familiares</h3>
      {familiares.length === 0 ? (
        <p className="portal-data-hint">Nenhum familiar.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {familiares.map((f) => (
            <li key={f.id}>
              <div>
                <strong>{f.nome}</strong>
                <span className="portal-crud-meta">
                  {f.tipo} #{String(f.ordem).padStart(2, "0")} ·{" "}
                  {f.socio_nome}
                </span>
              </div>
              <button
                type="button"
                className="portal-linkish"
                onClick={() => fill(f)}
              >
                Selecionar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function InfobancSection({
  registros,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: SectionProps & { registros: InfobancRow[] }) {
  const [tipocad, setTipocad] = useState<"F" | "J">("F");
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<(PessoaLookupMatch | LinkedEmpresa)[]>(
    [],
  );
  const [comboOpen, setComboOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [cdpesId, setCdpesId] = useState<number | null>(null);
  const [cdempId, setCdempId] = useState<number | null>(null);
  const [label, setLabel] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [editId, setEditId] = useState<number | null>(null);
  const [banco, setBanco] = useState("");
  const [agencia, setAgencia] = useState("");
  const [ccor, setCcor] = useState("");
  const [chpix, setChpix] = useState("");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setMatches([]);
    setComboOpen(false);
    setCdpesId(null);
    setCdempId(null);
    setLabel("");
    setModo("idle");
    setEditId(null);
    setBanco("");
    setAgencia("");
    setCcor("");
    setChpix("");
    setExcluir(false);
    setError(null);
    setOkMsg(null);
  }

  function fill(r: InfobancRow) {
    setEditId(r.id);
    setTipocad(r.tipocad);
    setCdpesId(r.cdpes_id);
    setCdempId(r.cdemp_id);
    setLabel(`${r.nome ?? "—"} · ${r.documento ?? "—"}`);
    setQ(r.nome ?? "");
    setBanco(r.banco ?? "");
    setAgencia(r.agencia ?? "");
    setCcor(r.ccor ?? "");
    setChpix(r.chpix ?? "");
    setModo("alteracao");
    setExcluir(false);
    setComboOpen(false);
  }

  async function buscarCadastro() {
    setError(null);
    const query = q.trim();
    if (!query) {
      setError("Informe nome ou documento.");
      return;
    }
    if (tipocad === "F") {
      const by =
        query.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
      const data = await postJson<{ matches: PessoaLookupMatch[] }>(
        "/api/portal/pessoas/lookup",
        {
          by,
          q: by === "cpf" ? query.replace(/\D/g, "") : query,
        },
      );
      setMatches(data.matches);
      setActive(0);
      setComboOpen(true);
      if (data.matches.length === 1) {
        const m = data.matches[0]!;
        setCdpesId(m.cdpes_id);
        setCdempId(null);
        setLabel(`${m.nome ?? "—"} · ${m.cpf ?? "—"}`);
        setQ(m.nome ?? "");
        setComboOpen(false);
      }
      return;
    }
    const by =
      query.replace(/\D/g, "").length === 14 ? "cnpj" : "nome_fantasia";
    const data = await postJson<{ matches: LinkedEmpresa[] }>(
      "/api/portal/empresas/lookup",
      {
        by,
        q: by === "cnpj" ? query.replace(/\D/g, "") : query,
      },
    );
    setMatches(data.matches);
    setActive(0);
    setComboOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setCdempId(m.cdemp_id);
      setCdpesId(null);
      setLabel(
        `${m.nome_fantasia || m.razao_social} · ${m.cnpj}`,
      );
      setQ(m.nome_fantasia || m.razao_social);
      setComboOpen(false);
    }
  }

  async function buscarChave(e: FormEvent) {
    e.preventDefault();
    if (tipocad === "F" && cdpesId == null) {
      setError("Selecione a pessoa.");
      return;
    }
    if (tipocad === "J" && cdempId == null) {
      setError("Selecione a empresa.");
      return;
    }
    setError(null);
    try {
      const data = await postJson<{
        modo: Modo;
        matches: InfobancRow[];
      }>("/api/portal/casarotaria/infobanc/lookup", {
        tipocad,
        cdpes_id: cdpesId,
        cdemp_id: cdempId,
      });
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Dados bancários encontrados — modo Alteração.");
      } else {
        setModo("inclusao");
        setEditId(null);
        setBanco("");
        setAgencia("");
        setCcor("");
        setChpix("");
        setExcluir(false);
        setOkMsg("Não encontrado — modo Inclusão (multilinha).");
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
        await postJson("/api/portal/casarotaria/infobanc", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Dados bancários excluídos (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ registro: InfobancRow }>(
        "/api/portal/casarotaria/infobanc",
        {
          id: editId,
          tipocad,
          cdpes_id: cdpesId,
          cdemp_id: cdempId,
          banco,
          agencia,
          ccor,
          chpix,
        },
      );
      fill(data.registro);
      setOkMsg("Dados bancários gravados.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const options: SoftSeekOption[] = matches.map((m) => {
    if ("cdpes_id" in m) {
      return {
        id: m.cdpes_id,
        label: m.nome ?? `#${m.cdpes_id}`,
        detail: m.cpf ?? undefined,
      };
    }
    return {
      id: m.cdemp_id,
      label: m.nome_fantasia || m.razao_social,
      detail: m.cnpj,
    };
  });

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscarChave}>
        <div className="portal-manut-actions">
          <button
            type="button"
            className={`portal-tab${tipocad === "F" ? " is-active" : ""}`}
            onClick={() => {
              setTipocad("F");
              limpar();
            }}
          >
            Física (CPF)
          </button>
          <button
            type="button"
            className={`portal-tab${tipocad === "J" ? " is-active" : ""}`}
            onClick={() => {
              setTipocad("J");
              limpar();
            }}
          >
            Jurídica (CNPJ)
          </button>
        </div>
        <label className="portal-login-field portal-span-2">
          <span>{tipocad === "F" ? "Pessoa" : "Empresa"}</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            disabled={saving}
            onKeyDown={(e) =>
              softSeekKeyDown(e, {
                open: comboOpen,
                options,
                activeIndex: active,
                onActiveIndexChange: setActive,
                onSelect: (opt) => {
                  if (tipocad === "F") {
                    const m = (matches as PessoaLookupMatch[]).find(
                      (x) => x.cdpes_id === opt.id,
                    );
                    if (!m) return;
                    setCdpesId(m.cdpes_id);
                    setCdempId(null);
                    setLabel(`${m.nome ?? "—"} · ${m.cpf ?? "—"}`);
                    setQ(m.nome ?? "");
                  } else {
                    const m = (matches as LinkedEmpresa[]).find(
                      (x) => x.cdemp_id === opt.id,
                    );
                    if (!m) return;
                    setCdempId(m.cdemp_id);
                    setCdpesId(null);
                    setLabel(
                      `${m.nome_fantasia || m.razao_social} · ${m.cnpj}`,
                    );
                    setQ(m.nome_fantasia || m.razao_social);
                  }
                  setComboOpen(false);
                },
                onClose: () => setComboOpen(false),
              })
            }
          />
        </label>
        <button
          type="button"
          className="portal-btn portal-btn-secondary"
          disabled={saving}
          onClick={() =>
            void buscarCadastro().catch((err) =>
              setError(String(err.message ?? err)),
            )
          }
        >
          Buscar cadastro
        </button>
        <SoftSeekCombo
          options={options}
          open={comboOpen}
          activeIndex={active}
          onActiveIndexChange={setActive}
          onSelect={(opt) => {
            if (tipocad === "F") {
              const m = (matches as PessoaLookupMatch[]).find(
                (x) => x.cdpes_id === opt.id,
              );
              if (!m) return;
              setCdpesId(m.cdpes_id);
              setCdempId(null);
              setLabel(`${m.nome ?? "—"} · ${m.cpf ?? "—"}`);
              setQ(m.nome ?? "");
            } else {
              const m = (matches as LinkedEmpresa[]).find(
                (x) => x.cdemp_id === opt.id,
              );
              if (!m) return;
              setCdempId(m.cdemp_id);
              setCdpesId(null);
              setLabel(`${m.nome_fantasia || m.razao_social} · ${m.cnpj}`);
              setQ(m.nome_fantasia || m.razao_social);
            }
            setComboOpen(false);
          }}
          onClose={() => setComboOpen(false)}
        />
        {label ? <p className="portal-data-hint">Selecionado: {label}</p> : null}
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar chave
        </button>
      </form>

      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
          <p className="portal-data-hint">
            Várias contas: uma por linha nos campos abaixo.
          </p>
          <div className="portal-form-grid">
            <label className="portal-login-field portal-span-2">
              <span>Banco</span>
              <textarea
                value={banco}
                onChange={(e) => setBanco(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Agência</span>
              <textarea
                value={agencia}
                onChange={(e) => setAgencia(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Conta corrente</span>
              <textarea
                value={ccor}
                onChange={(e) => setCcor(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Chave PIX</span>
              <textarea
                value={chpix}
                onChange={(e) => setChpix(e.target.value)}
                rows={3}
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

      <h3 className="portal-data-subtitle">Registros</h3>
      {registros.length === 0 ? (
        <p className="portal-data-hint">Nenhum dado bancário.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {registros.map((r) => (
            <li key={r.id}>
              <div>
                <strong>{r.nome}</strong>
                <span className="portal-crud-meta">
                  {r.tipocad === "F" ? "Física" : "Jurídica"} ·{" "}
                  {r.documento}
                </span>
              </div>
              <button
                type="button"
                className="portal-linkish"
                onClick={() => fill(r)}
              >
                Selecionar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AgendaSection({
  clubes,
  agenda,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: SectionProps & { clubes: ClubeRow[]; agenda: AgendaRow[] }) {
  const [by, setBy] = useState<"id" | "titulo">("titulo");
  const [q, setQ] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [matches, setMatches] = useState<AgendaRow[]>([]);
  const [active, setActive] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [titulo, setTitulo] = useState("");
  const [clubeId, setClubeId] = useState<number | "">("");
  const [respQ, setRespQ] = useState("");
  const [respId, setRespId] = useState<number | null>(null);
  const [respMatches, setRespMatches] = useState<PessoaLookupMatch[]>([]);
  const [respOpen, setRespOpen] = useState(false);
  const [respActive, setRespActive] = useState(0);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [finalidade, setFinalidade] = useState("");
  const [status, setStatus] = useState<AgendaStatus>("agendado");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setModo("idle");
    setMatches([]);
    setEditId(null);
    setTitulo("");
    setClubeId("");
    setRespQ("");
    setRespId(null);
    setRespMatches([]);
    setRespOpen(false);
    setInicio("");
    setFim("");
    setFinalidade("");
    setStatus("agendado");
    setExcluir(false);
    setError(null);
    setOkMsg(null);
  }

  function fill(a: AgendaRow) {
    setEditId(a.id);
    setTitulo(a.titulo);
    setClubeId(a.clube_id);
    setRespId(a.responsavel_cdpes_id);
    setRespQ(a.responsavel_nome ?? "");
    setInicio(toDatetimeLocal(a.inicio));
    setFim(toDatetimeLocal(a.fim));
    setFinalidade(a.finalidade ?? "");
    setStatus(a.status);
    setModo("alteracao");
    setMatches([]);
    setExcluir(false);
    setQ(by === "id" ? String(a.id) : a.titulo);
  }

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const data = await postJson<{
        modo: Modo;
        matches: AgendaRow[];
      }>("/api/portal/casarotaria/agenda/lookup", { by, q });
      setMatches(data.matches);
      setActive(0);
      if (data.modo === "alteracao" && data.matches[0]) {
        fill(data.matches[0]);
        setOkMsg("Agendamento encontrado — modo Alteração.");
      } else if (data.modo === "inclusao") {
        setModo("inclusao");
        setEditId(null);
        setTitulo(by === "titulo" ? q : "");
        setExcluir(false);
        setOkMsg(
          by === "id"
            ? "Id livre — modo Inclusão (informe os demais campos)."
            : "Não encontrado — modo Inclusão.",
        );
      } else {
        setModo("lista");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function buscarResp() {
    const query = respQ.trim();
    if (!query) return;
    const byDoc =
      query.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
    const data = await postJson<{ matches: PessoaLookupMatch[] }>(
      "/api/portal/pessoas/lookup",
      {
        by: byDoc,
        q: byDoc === "cpf" ? query.replace(/\D/g, "") : query,
      },
    );
    setRespMatches(data.matches);
    setRespActive(0);
    setRespOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setRespId(m.cdpes_id);
      setRespQ(m.nome ?? "");
      setRespOpen(false);
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (clubeId === "") {
      setError("Clube obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/agenda", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Agendamento excluído (soft-delete).");
        await onReload();
        return;
      }
      const data = await postJson<{ item: AgendaRow }>(
        "/api/portal/casarotaria/agenda",
        {
          id: editId,
          titulo,
          clube_id: clubeId,
          responsavel_cdpes_id: respId,
          inicio: inicio ? new Date(inicio).toISOString() : "",
          fim: fim ? new Date(fim).toISOString() : "",
          finalidade,
          status,
        },
      );
      fill(data.item);
      setOkMsg("Agendamento gravado.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const options: SoftSeekOption[] = matches.map((m) => ({
    id: m.id,
    label: m.titulo,
    detail: `${m.clube_nome ?? ""} · ${toDatetimeLocal(m.inicio)}`,
  }));

  const respOptions: SoftSeekOption[] = respMatches.map((m) => ({
    id: m.cdpes_id,
    label: m.nome ?? `#${m.cdpes_id}`,
    detail: m.cpf ?? undefined,
  }));

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Buscar por</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as "id" | "titulo")}
          >
            <option value="titulo">Título</option>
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
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
          <div className="portal-form-grid">
            <label className="portal-login-field portal-span-2">
              <span>Evento / reunião</span>
              <input
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Clube</span>
              <select
                value={clubeId === "" ? "" : String(clubeId)}
                onChange={(e) =>
                  setClubeId(e.target.value ? Number(e.target.value) : "")
                }
                required
                disabled={saving}
              >
                <option value="">—</option>
                {clubes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field">
              <span>Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AgendaStatus)}
                disabled={saving}
              >
                {AGENDA_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field">
              <span>Início</span>
              <input
                type="datetime-local"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Término</span>
              <input
                type="datetime-local"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Responsável (pessoa)</span>
              <input
                value={respQ}
                onChange={(e) => setRespQ(e.target.value)}
                disabled={saving}
                onKeyDown={(e) =>
                  softSeekKeyDown(e, {
                    open: respOpen,
                    options: respOptions,
                    activeIndex: respActive,
                    onActiveIndexChange: setRespActive,
                    onSelect: (opt) => {
                      const m = respMatches.find((x) => x.cdpes_id === opt.id);
                      if (!m) return;
                      setRespId(m.cdpes_id);
                      setRespQ(m.nome ?? "");
                      setRespOpen(false);
                    },
                    onClose: () => setRespOpen(false),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              disabled={saving}
              onClick={() =>
                void buscarResp().catch((err) =>
                  setError(String(err.message ?? err)),
                )
              }
            >
              Buscar responsável
            </button>
            <SoftSeekCombo
              options={respOptions}
              open={respOpen}
              activeIndex={respActive}
              onActiveIndexChange={setRespActive}
              onSelect={(opt) => {
                const m = respMatches.find((x) => x.cdpes_id === opt.id);
                if (!m) return;
                setRespId(m.cdpes_id);
                setRespQ(m.nome ?? "");
                setRespOpen(false);
              }}
              onClose={() => setRespOpen(false)}
            />
            <label className="portal-login-field portal-span-2">
              <span>Finalidade</span>
              <textarea
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value)}
                rows={3}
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

      <h3 className="portal-data-subtitle">Agenda</h3>
      {agenda.length === 0 ? (
        <p className="portal-data-hint">Nenhum agendamento.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {agenda.map((a) => (
            <li key={a.id}>
              <div>
                <strong>{a.titulo}</strong>
                <span className="portal-crud-meta">
                  {toDatetimeLocal(a.inicio)} → {toDatetimeLocal(a.fim)} ·{" "}
                  {a.clube_nome} · {a.status}
                </span>
              </div>
              <button
                type="button"
                className="portal-linkish"
                onClick={() => fill(a)}
              >
                Selecionar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

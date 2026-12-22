"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import type { CotaRow } from "@/lib/cota";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalLusefinPremios } from "./PortalLusefinPremios";
import { PortalLusefinResultado } from "./PortalLusefinResultado";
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
  usePessoaLookups,
  type PessoaFormState,
} from "./PortalPessoaFields";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "./SoftSeekCombo";
import { useHotkeys, YesNoPrompt } from "./YesNoPrompt";

type View = "menu" | "cadastro" | "premios" | "resultado";
type Etapa = "tipo" | "busca" | "entidade" | "cota";
type Tipo = "F" | "J";
type Finish = "gravar" | "inativar" | "sair" | null;

type Cadastro = { tipo: Tipo; id: number; nome: string; documento: string | null };

type LookupResponse = {
  ok?: boolean;
  error?: string;
  modo?: "inclusao" | "alteracao" | "lista";
  matches?: unknown[];
  truncated?: boolean;
};

const emptyCota = () => ({ renda: "", parcela: "", credito: "", pep: "N" });

function fmtMoney(v: string | null | undefined): string {
  if (v == null || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function nomeEmpresa(e: LinkedEmpresa): string {
  return e.nome_fantasia || e.razao_social || "(sem nome)";
}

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

export function PortalLusefinFlow() {
  const router = useRouter();
  const { escolarOptions, estcivOptions } = usePessoaLookups();

  const [view, setView] = useState<View>("menu");
  const [confirmSair, setConfirmSair] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [etapa, setEtapa] = useState<Etapa>("tipo");
  const [tipo, setTipo] = useState<Tipo>("F");

  // —— busca da entidade ——
  const [by, setBy] = useState<"nome" | "doc">("nome");
  const [q, setQ] = useState("");
  const [comboOpen, setComboOpen] = useState(false);
  const [matches, setMatches] = useState<(PessoaLookupMatch | LinkedEmpresa)[]>(
    [],
  );
  const [truncated, setTruncated] = useState(false);
  const [active, setActive] = useState(0);

  // —— formulário da entidade ——
  const [entId, setEntId] = useState<number | null>(null);
  const [entModo, setEntModo] = useState<"inclusao" | "alteracao">("inclusao");
  const [pessoaForm, setPessoaForm] = useState<PessoaFormState>(emptyPessoaForm);
  const [empresaForm, setEmpresaForm] =
    useState<EmpresaFormState>(emptyEmpresaForm);
  const [gravarEntidade, setGravarEntidade] = useState(false);

  // —— cotas ——
  const [cadastro, setCadastro] = useState<Cadastro | null>(null);
  const [cotasDoCadastro, setCotasDoCadastro] = useState<CotaRow[]>([]);
  const [grupo, setGrupo] = useState("");
  const [cotaNum, setCotaNum] = useState("");
  const [cModo, setCModo] = useState<"idle" | "inclusao" | "alteracao">("idle");
  const [cExists, setCExists] = useState(false);
  const [cForm, setCForm] = useState(emptyCota);
  const [finish, setFinish] = useState<Finish>(null);
  const [cotaEpoch, setCotaEpoch] = useState(0);

  function clearMsgs() {
    setError(null);
    setOkMsg(null);
  }

  const resetCota = useCallback(() => {
    setCotaEpoch((n) => n + 1);
    setGrupo("");
    setCotaNum("");
    setCModo("idle");
    setCExists(false);
    setCForm(emptyCota());
    setFinish(null);
  }, []);

  const resetEntidade = useCallback(() => {
    setBy("nome");
    setQ("");
    setComboOpen(false);
    setMatches([]);
    setTruncated(false);
    setActive(0);
    setEntId(null);
    setEntModo("inclusao");
    setPessoaForm(emptyPessoaForm());
    setEmpresaForm(emptyEmpresaForm());
    setGravarEntidade(false);
    setCadastro(null);
    setCotasDoCadastro([]);
    resetCota();
  }, [resetCota]);

  function voltarInicioEntidade() {
    resetEntidade();
    setEtapa("tipo");
  }

  function escolherTipo(t: Tipo) {
    resetEntidade();
    clearMsgs();
    setTipo(t);
    setEtapa("busca");
  }

  function abrirMenu(next: View) {
    clearMsgs();
    setConfirmSair(false);
    if (next === "cadastro") {
      voltarInicioEntidade();
    }
    setView(next);
  }

  async function encerrarSessao() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/portal/lusefin");
      router.refresh();
      setBusy(false);
    }
  }

  useHotkeys(
    {
      c: () => abrirMenu("cadastro"),
      p: () => abrirMenu("premios"),
      r: () => abrirMenu("resultado"),
      s: () => setConfirmSair(true),
    },
    view === "menu" && !confirmSair,
  );

  useHotkeys(
    { f: () => escolherTipo("F"), j: () => escolherTipo("J") },
    view === "cadastro" && etapa === "tipo",
  );

  // ——— busca ———

  function fillPessoa(m: PessoaLookupMatch) {
    setEntId(m.cdpes_id);
    setPessoaForm(pessoaFormFromRecord(m));
    setEntModo("alteracao");
    setComboOpen(false);
    setMatches([]);
    setEtapa("entidade");
  }

  function fillEmpresa(m: LinkedEmpresa) {
    setEntId(m.cdemp_id);
    setEmpresaForm(empresaFormFromRecord(m));
    setEntModo("alteracao");
    setComboOpen(false);
    setMatches([]);
    setEtapa("entidade");
  }

  function selecionar(index: number) {
    const m = matches[index];
    if (!m) return;
    if (tipo === "F") fillPessoa(m as PessoaLookupMatch);
    else fillEmpresa(m as LinkedEmpresa);
    setOkMsg("Registro selecionado — modo Alteração.");
  }

  const options: SoftSeekOption[] =
    tipo === "F"
      ? (matches as PessoaLookupMatch[]).map((m) => ({
          id: m.cdpes_id,
          label: m.nome || "(sem nome)",
          detail: [
            m.cpf ? `CPF ${m.cpf}` : null,
            `#${m.cdpes_id}`,
            m.endcid ? `${m.endcid}/${m.enduf ?? ""}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
        }))
      : (matches as LinkedEmpresa[]).map((m) => ({
          id: m.cdemp_id,
          label: nomeEmpresa(m),
          detail: [
            m.nome_fantasia && m.razao_social ? m.razao_social : null,
            `CNPJ ${m.cnpj}`,
            `#${m.cdemp_id}`,
          ]
            .filter(Boolean)
            .join(" · "),
        }));

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearMsgs();
    try {
      const apiBy = by === "doc" ? (tipo === "F" ? "cpf" : "cnpj") : "nome";
      const data = await postJson<LookupResponse>(
        "/api/portal/lusefin/entidades/lookup",
        { tipo, by: apiBy, q },
      );
      const found = data.matches ?? [];
      setActive(0);
      setTruncated(Boolean(data.truncated));
      if (data.modo === "lista") {
        setMatches(found as (PessoaLookupMatch | LinkedEmpresa)[]);
        setComboOpen(true);
        setOkMsg(
          data.truncated
            ? "Muitos resultados — refine o texto ou escolha no combo (↑↓ Enter)."
            : "Escolha no combo (↑↓) e confirme com Enter.",
        );
        return;
      }
      if (data.modo === "alteracao" && found[0]) {
        if (tipo === "F") fillPessoa(found[0] as PessoaLookupMatch);
        else fillEmpresa(found[0] as LinkedEmpresa);
        setOkMsg("Registro encontrado — modo Alteração.");
        return;
      }
      setEntId(null);
      setEntModo("inclusao");
      setMatches([]);
      setComboOpen(false);
      if (tipo === "F") {
        const blank = emptyPessoaForm();
        if (by === "nome") blank.nome = q;
        else blank.cpf = q.replace(/\D/g, "");
        setPessoaForm(blank);
      } else {
        const blank = emptyEmpresaForm();
        if (by === "nome") blank.nome_fantasia = q;
        else blank.cnpj = q.replace(/\D/g, "");
        setEmpresaForm(blank);
      }
      setEtapa("entidade");
      setOkMsg("Não encontrado — modo Inclusão.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    } finally {
      setBusy(false);
    }
  }

  // ——— entidade ———

  function pedirGravarEntidade(e: FormEvent) {
    e.preventDefault();
    clearMsgs();
    setGravarEntidade(true);
  }

  async function salvarEntidade() {
    setBusy(true);
    clearMsgs();
    try {
      let cad: Cadastro;
      if (tipo === "F") {
        const data = await postJson<{
          cdcadId: number;
          pessoa: PessoaLookupMatch | null;
        }>("/api/portal/lusefin/entidades", {
          tipo: "F",
          id: entId ?? undefined,
          ...pessoaFormToInput(pessoaForm),
        });
        cad = {
          tipo: "F",
          id: data.cdcadId,
          nome: data.pessoa?.nome || pessoaForm.nome || "(sem nome)",
          documento: data.pessoa?.cpf ?? null,
        };
      } else {
        const data = await postJson<{
          cdcadId: number;
          empresa: LinkedEmpresa | null;
        }>("/api/portal/lusefin/entidades", {
          tipo: "J",
          id: entId ?? undefined,
          ...empresaFormToInput(empresaForm),
        });
        cad = {
          tipo: "J",
          id: data.cdcadId,
          nome: data.empresa
            ? nomeEmpresa(data.empresa)
            : empresaForm.nome_fantasia || empresaForm.razao_social,
          documento: data.empresa?.cnpj ?? null,
        };
      }
      setGravarEntidade(false);
      setCadastro(cad);
      resetCota();
      await carregarCotas(cad);
      setEtapa("cota");
      setOkMsg(
        `Cadastro gravado em ${tipo === "F" ? "public.cdpes" : "public.cdemp"} — informe grupo e cota.`,
      );
    } catch (err) {
      setGravarEntidade(false);
      setError(err instanceof Error ? err.message : "Falha ao gravar cadastro.");
    } finally {
      setBusy(false);
    }
  }

  function naoGravarEntidade() {
    voltarInicioEntidade();
    setOkMsg("Cadastro não gravado — recomece pela escolha F/J.");
  }

  // ——— cotas ———

  async function carregarCotas(cad: Cadastro) {
    try {
      const res = await fetch(
        `/api/portal/cotas?tipocad=${cad.tipo}&cdcad_id=${cad.id}`,
        { cache: "no-store" },
      );
      const data = (await res.json()) as { ok?: boolean; cotas?: CotaRow[] };
      setCotasDoCadastro(res.ok && data.ok ? (data.cotas ?? []) : []);
    } catch {
      setCotasDoCadastro([]);
    }
  }

  function aplicarCota(r: CotaRow) {
    setCForm({
      renda: fmtMoney(r.renda),
      parcela: fmtMoney(r.parcela),
      credito: fmtMoney(r.credito),
      pep: r.pep,
    });
  }

  async function buscarCota(e: FormEvent) {
    e.preventDefault();
    if (!cadastro) return;
    setBusy(true);
    clearMsgs();
    try {
      const data = await postJson<{
        modo: "inclusao" | "alteracao" | "conflito";
        record?: CotaRow;
        message?: string;
      }>("/api/portal/cotas/lookup", {
        tipocad: cadastro.tipo,
        cdcad_id: cadastro.id,
        grupo: Number(grupo),
        cota: Number(cotaNum),
      });
      if (data.modo === "conflito") {
        setCModo("idle");
        setError(data.message ?? "Grupo/cota já pertence a outro titular.");
        return;
      }
      if (data.modo === "alteracao" && data.record) {
        aplicarCota(data.record);
        setCModo("alteracao");
        setCExists(true);
        setOkMsg("Cota encontrada — modo Alteração.");
      } else {
        setCForm(emptyCota());
        setCModo("inclusao");
        setCExists(false);
        setOkMsg("Cota não encontrada — modo Inclusão.");
      }
    } catch (err) {
      setCModo("idle");
      setError(err instanceof Error ? err.message : "Falha no lookup de cota.");
    } finally {
      setBusy(false);
    }
  }

  function pedirFinalizarCota(e: FormEvent) {
    e.preventDefault();
    clearMsgs();
    setFinish("gravar");
  }

  function proximoPassoAposGravar(exists: boolean) {
    setFinish(exists ? "inativar" : "sair");
  }

  async function gravarCota() {
    if (!cadastro) return;
    const existed = cExists;
    setBusy(true);
    clearMsgs();
    try {
      const data = await postJson<{ cota: CotaRow }>("/api/portal/cotas", {
        action: "save",
        tipocad: cadastro.tipo,
        cdcad_id: cadastro.id,
        grupo: Number(grupo),
        cota: Number(cotaNum),
        ...cForm,
      });
      aplicarCota(data.cota);
      setCModo("alteracao");
      setCExists(true);
      setOkMsg("Cota gravada.");
      proximoPassoAposGravar(existed);
    } catch (err) {
      setFinish(null);
      setError(err instanceof Error ? err.message : "Falha ao gravar cota.");
    } finally {
      setBusy(false);
    }
  }

  async function inativarCota() {
    if (!cadastro) return;
    setBusy(true);
    clearMsgs();
    try {
      await postJson<{ inativada?: boolean }>("/api/portal/cotas", {
        action: "inativar",
        tipocad: cadastro.tipo,
        cdcad_id: cadastro.id,
        grupo: Number(grupo),
        cota: Number(cotaNum),
      });
      setCExists(false);
      setOkMsg("Cota inativada (exclusão lógica).");
      setFinish("sair");
    } catch (err) {
      setFinish(null);
      setError(err instanceof Error ? err.message : "Falha ao inativar cota.");
    } finally {
      setBusy(false);
    }
  }

  async function sairDaCota(sair: boolean) {
    const msg = okMsg;
    if (sair) {
      voltarInicioEntidade();
      setOkMsg(msg);
      return;
    }
    resetCota();
    if (cadastro) await carregarCotas(cadastro);
    setOkMsg(msg);
  }

  // ——— render ———

  if (view === "premios") {
    return <PortalLusefinPremios onExit={() => abrirMenu("menu")} />;
  }

  if (view === "resultado") {
    return <PortalLusefinResultado onExit={() => abrirMenu("menu")} />;
  }

  if (view === "menu") {
    return (
      <div className="portal-cadastro portal-lusefin">
        <header className="portal-cadastro-head">
          <h2 className="portal-data-title">LUSEAN FINANÇAS</h2>
          <p className="portal-data-hint">
            Escolha uma opção (atalhos C, P, R e S).
          </p>
        </header>
        {error ? (
          <p className="error-text" role="alert">
            {error}
          </p>
        ) : null}
        {confirmSair ? (
          <YesNoPrompt
            question="Encerrar a sessão e voltar ao login?"
            disabled={busy}
            onYes={() => void encerrarSessao()}
            onNo={() => setConfirmSair(false)}
          />
        ) : (
          <div className="portal-manut-actions portal-menu-actions">
            <button
              type="button"
              className="portal-btn"
              onClick={() => abrirMenu("cadastro")}
            >
              Cadastros (entidades / cotas) (C)
            </button>
            <button
              type="button"
              className="portal-btn"
              onClick={() => abrirMenu("premios")}
            >
              Prêmios (P)
            </button>
            <button
              type="button"
              className="portal-btn"
              onClick={() => abrirMenu("resultado")}
            >
              Resultado / Consulta sorteio (R)
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={() => setConfirmSair(true)}
            >
              SAIR (S)
            </button>
          </div>
        )}
      </div>
    );
  }

  const tipoLabel = tipo === "F" ? "Pessoa física" : "Pessoa jurídica";

  return (
    <div className="portal-cadastro portal-lusefin">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Cadastros — entidades e cotas</h2>
        <p className="portal-data-hint">
          Entidade (F/J) em <code>public</code> → cota (grupo + cota) em{" "}
          <code>lusefin.cotas</code>. Cada passo descobre se o registro existe
          (Alteração) ou é novo (Inclusão).
        </p>
      </header>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-ok-text">{okMsg}</p> : null}

      {etapa === "tipo" ? (
        <div className="portal-manut">
          <p className="portal-yn-question">
            Pessoa física ou jurídica?{" "}
            <span className="portal-yn-keys">(F/J)</span>
          </p>
          <div className="portal-manut-actions">
            <button
              type="button"
              className="portal-btn"
              onClick={() => escolherTipo("F")}
            >
              Física (F)
            </button>
            <button
              type="button"
              className="portal-btn"
              onClick={() => escolherTipo("J")}
            >
              Jurídica (J)
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={() => abrirMenu("menu")}
            >
              Voltar ao menu
            </button>
          </div>
        </div>
      ) : null}

      {etapa === "busca" ? (
        <div className="portal-manut">
          <form className="portal-form-grid" onSubmit={buscar}>
            <label className="portal-login-field">
              Buscar por
              <select
                value={by}
                onChange={(e) => {
                  setBy(e.target.value as "nome" | "doc");
                  setMatches([]);
                  setComboOpen(false);
                }}
              >
                <option value="nome">
                  {tipo === "F"
                    ? "Nome (softseek)"
                    : "Nome fantasia / razão social (softseek)"}
                </option>
                <option value="doc">{tipo === "F" ? "CPF" : "CNPJ"}</option>
              </select>
            </label>
            <label className="portal-login-field">
              {by === "doc"
                ? tipo === "F"
                  ? "CPF"
                  : "CNPJ"
                : tipo === "F"
                  ? "Nome"
                  : "Nome fantasia ou razão social"}
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  if (comboOpen) setComboOpen(false);
                }}
                onKeyDown={(ev) =>
                  softSeekKeyDown(ev, {
                    open: comboOpen,
                    options,
                    activeIndex: active,
                    onActiveIndexChange: setActive,
                    onSelect: (_opt, index) => selecionar(index),
                    onClose: () => {
                      setMatches([]);
                      setComboOpen(false);
                    },
                  })
                }
                required
              />
            </label>
            <button type="submit" className="portal-btn" disabled={busy}>
              Buscar
            </button>
          </form>
          <SoftSeekCombo
            open={comboOpen}
            options={options}
            activeIndex={active}
            onActiveIndexChange={setActive}
            truncated={truncated}
            onSelect={(_opt, index) => selecionar(index)}
            onClose={() => {
              setMatches([]);
              setComboOpen(false);
            }}
          />
          <div className="portal-manut-actions">
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              disabled={busy}
              onClick={voltarInicioEntidade}
            >
              Voltar (F/J)
            </button>
          </div>
        </div>
      ) : null}

      {etapa === "entidade" ? (
        <form className="portal-manut-body" onSubmit={pedirGravarEntidade}>
          <p className="portal-data-hint">
            {tipoLabel} — modo{" "}
            <strong>{entModo === "alteracao" ? "Alteração" : "Inclusão"}</strong>
            {entId != null ? (
              <>
                {" "}
                · {tipo === "F" ? "cdpes_id" : "cdemp_id"} <code>{entId}</code>
              </>
            ) : null}
          </p>
          {tipo === "F" ? (
            <PortalPessoaFields
              value={pessoaForm}
              onChange={setPessoaForm}
              escolarOptions={escolarOptions}
              estcivOptions={estcivOptions}
              disabled={busy || gravarEntidade}
            />
          ) : (
            <PortalEmpresaFields
              value={empresaForm}
              onChange={setEmpresaForm}
              disabled={busy || gravarEntidade}
            />
          )}
          {gravarEntidade ? (
            <YesNoPrompt
              question="Gravar cadastro?"
              hint="Não = descarta e volta à escolha F/J."
              disabled={busy}
              onYes={() => void salvarEntidade()}
              onNo={naoGravarEntidade}
            />
          ) : (
            <div className="portal-manut-actions">
              <button type="submit" className="portal-btn" disabled={busy}>
                Continuar
              </button>
              <button
                type="button"
                className="portal-btn portal-btn-secondary"
                disabled={busy}
                onClick={() => {
                  clearMsgs();
                  setQ("");
                  setMatches([]);
                  setComboOpen(false);
                  setEtapa("busca");
                  setEntId(null);
                }}
              >
                Nova busca
              </button>
            </div>
          )}
        </form>
      ) : null}

      {etapa === "cota" && cadastro ? (
        <div className="portal-manut">
          <p className="portal-data-hint">
            <strong>{cadastro.nome}</strong> ·{" "}
            {cadastro.tipo === "F" ? "CPF" : "CNPJ"}{" "}
            <code>{cadastro.documento ?? "—"}</code> · tipocad{" "}
            <code>{cadastro.tipo}</code> · cdcad_id <code>{cadastro.id}</code>
          </p>
          {cotasDoCadastro.length > 0 ? (
            <p className="portal-data-hint">
              Cotas ativas deste cadastro:{" "}
              {cotasDoCadastro.map((c) => `${c.grupo}/${c.cota}`).join(", ")}
            </p>
          ) : null}

          <form className="portal-form-grid" onSubmit={buscarCota}>
            <label className="portal-login-field">
              Grupo
              <input
                key={cotaEpoch}
                autoFocus
                value={grupo}
                onChange={(e) => setGrupo(e.target.value)}
                inputMode="numeric"
                disabled={cModo !== "idle"}
                required
              />
            </label>
            <label className="portal-login-field">
              Cota
              <input
                value={cotaNum}
                onChange={(e) => setCotaNum(e.target.value)}
                inputMode="numeric"
                disabled={cModo !== "idle"}
                required
              />
            </label>
            {cModo === "idle" ? (
              <button type="submit" className="portal-btn" disabled={busy}>
                Buscar cota
              </button>
            ) : (
              <button
                type="button"
                className="portal-btn portal-btn-secondary"
                disabled={busy || finish !== null}
                onClick={() => {
                  clearMsgs();
                  resetCota();
                }}
              >
                Trocar grupo/cota
              </button>
            )}
          </form>

          {cModo !== "idle" ? (
            <form className="portal-manut-body" onSubmit={pedirFinalizarCota}>
              <p className="portal-data-hint">
                Grupo <code>{grupo}</code> / cota <code>{cotaNum}</code> — modo{" "}
                <strong>
                  {cModo === "alteracao" ? "Alteração" : "Inclusão"}
                </strong>
              </p>
              <div className="portal-form-grid">
                <label className="portal-login-field">
                  Renda (R$)
                  <input
                    value={cForm.renda}
                    onChange={(e) =>
                      setCForm((f) => ({ ...f, renda: e.target.value }))
                    }
                    inputMode="decimal"
                    placeholder="opcional"
                    disabled={busy || finish !== null}
                  />
                </label>
                <label className="portal-login-field">
                  Parcela (R$)
                  <input
                    value={cForm.parcela}
                    onChange={(e) =>
                      setCForm((f) => ({ ...f, parcela: e.target.value }))
                    }
                    inputMode="decimal"
                    placeholder="opcional"
                    disabled={busy || finish !== null}
                  />
                </label>
                <label className="portal-login-field">
                  Crédito (R$)
                  <input
                    value={cForm.credito}
                    onChange={(e) =>
                      setCForm((f) => ({ ...f, credito: e.target.value }))
                    }
                    inputMode="decimal"
                    placeholder="opcional"
                    disabled={busy || finish !== null}
                  />
                </label>
                <label className="portal-login-field">
                  PEP (pessoa politicamente exposta)
                  <select
                    value={cForm.pep}
                    onChange={(e) =>
                      setCForm((f) => ({ ...f, pep: e.target.value }))
                    }
                    disabled={busy || finish !== null}
                  >
                    <option value="N">N — Não</option>
                    <option value="S">S — Sim</option>
                  </select>
                </label>
              </div>

              {finish === null ? (
                <div className="portal-manut-actions">
                  <button type="submit" className="portal-btn" disabled={busy}>
                    Concluir
                  </button>
                </div>
              ) : null}
              {finish === "gravar" ? (
                <YesNoPrompt
                  question="Gravar?"
                  disabled={busy}
                  onYes={() => void gravarCota()}
                  onNo={() => proximoPassoAposGravar(cExists)}
                />
              ) : null}
              {finish === "inativar" ? (
                <YesNoPrompt
                  question="Inativar esta cota?"
                  hint="Exclusão lógica da cota; o cadastro em public permanece."
                  disabled={busy}
                  onYes={() => void inativarCota()}
                  onNo={() => setFinish("sair")}
                />
              ) : null}
              {finish === "sair" ? (
                <YesNoPrompt
                  question="SAIR?"
                  hint="Não = próxima cota deste cadastro · Sim = volta ao início do cadastro de entidades."
                  disabled={busy}
                  onYes={() => void sairDaCota(true)}
                  onNo={() => void sairDaCota(false)}
                />
              ) : null}
            </form>
          ) : null}

          {cModo === "idle" ? (
            <div className="portal-manut-actions">
              <button
                type="button"
                className="portal-btn portal-btn-secondary"
                disabled={busy}
                onClick={voltarInicioEntidade}
              >
                SAIR (início do cadastro)
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

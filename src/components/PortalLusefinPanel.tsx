"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { CotaRow } from "@/lib/cota";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import type { SorteioRow } from "@/lib/sorteio";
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

type Tab = "cotas" | "sorteios" | "pessoas";
type Modo = "idle" | "inclusao" | "alteracao" | "lista";

type PremioForm = {
  ordempr: number;
  premio: string;
  grupo1: string;
  grupo2: string;
  grupo3: string;
  grupo4: string;
  grupo5: string;
};

function emptyPremios(): PremioForm[] {
  return [1, 2, 3, 4, 5].map((ordempr) => ({
    ordempr,
    premio: "",
    grupo1: "",
    grupo2: "",
    grupo3: "",
    grupo4: "",
    grupo5: "",
  }));
}

function premiosFromRows(rows: SorteioRow[]): PremioForm[] {
  const byOrd = new Map(rows.map((r) => [r.ordempr, r]));
  return [1, 2, 3, 4, 5].map((ordempr) => {
    const r = byOrd.get(ordempr);
    return {
      ordempr,
      premio: r ? String(r.premio) : "",
      grupo1: r ? String(r.grupo1) : "",
      grupo2: r ? String(r.grupo2) : "",
      grupo3: r ? String(r.grupo3) : "",
      grupo4: r ? String(r.grupo4) : "",
      grupo5: r ? String(r.grupo5) : "",
    };
  });
}

export function PortalLusefinPanel() {
  const [tab, setTab] = useState<Tab>("cotas");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  // —— Cota ——
  const [cGrupo, setCGrupo] = useState("");
  const [cCota, setCCota] = useState("");
  const [cModo, setCModo] = useState<Modo>("idle");
  const [cId, setCId] = useState<number | null>(null);
  const [cNome, setCNome] = useState("");
  const [cCpf, setCCpf] = useState("");
  const [cCelular, setCCelular] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cExcluir, setCExcluir] = useState(false);

  // —— Sorteio ——
  const [sConcurso, setSConcurso] = useState("");
  const [sModo, setSModo] = useState<Modo>("idle");
  const [sData, setSData] = useState("");
  const [sPremios, setSPremios] = useState<PremioForm[]>(emptyPremios);
  const [sExcluir, setSExcluir] = useState(false);

  // —— Pessoas ——
  const [pBy, setPBy] = useState<"cpf" | "nome">("nome");
  const [pQ, setPQ] = useState("");
  const [pModo, setPModo] = useState<Modo>("idle");
  const [pMatches, setPMatches] = useState<PessoaLookupMatch[]>([]);
  const [pTruncated, setPTruncated] = useState(false);
  const [pActive, setPActive] = useState(0);
  const [pCdpesId, setPCdpesId] = useState<number | null>(null);
  const [pForm, setPForm] = useState<PessoaFormState>(emptyPessoaForm);
  const [pExcluir, setPExcluir] = useState(false);
  const [escolarOptions, setEscolarOptions] = useState<
    { id: number; escol: string }[]
  >([]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/portal/lookups/escolar", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          items?: { id: number; escol: string }[];
        };
        if (res.ok && data.ok) setEscolarOptions(data.items ?? []);
      } catch {
        /* optional */
      }
    })();
  }, []);

  function clearMsgs() {
    setError(null);
    setOkMsg(null);
  }

  function limparCota() {
    setCGrupo("");
    setCCota("");
    setCModo("idle");
    setCId(null);
    setCNome("");
    setCCpf("");
    setCCelular("");
    setCEmail("");
    setCExcluir(false);
    clearMsgs();
  }

  function limparSorteio() {
    setSConcurso("");
    setSModo("idle");
    setSData("");
    setSPremios(emptyPremios());
    setSExcluir(false);
    clearMsgs();
  }

  function limparPessoa() {
    setPQ("");
    setPModo("idle");
    setPMatches([]);
    setPTruncated(false);
    setPActive(0);
    setPCdpesId(null);
    setPForm(emptyPessoaForm());
    setPExcluir(false);
    clearMsgs();
  }

  function fillPessoa(m: PessoaLookupMatch) {
    setPCdpesId(m.cdpes_id);
    setPForm(pessoaFormFromRecord(m));
    setPModo("alteracao");
    setPMatches([]);
    setPTruncated(false);
    setPExcluir(false);
    setPQ(m.nome ?? m.cpf ?? pQ);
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

  async function buscarCota(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearMsgs();
    setCExcluir(false);
    try {
      const res = await fetch("/api/portal/cotas/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ grupo: Number(cGrupo), cota: Number(cCota) }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        found?: boolean;
        modo?: Modo;
        record?: CotaRow;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha no lookup.");
      if (data.found && data.record) {
        setCModo("alteracao");
        setCId(data.record.id);
        setCNome(data.record.nome ?? "");
        setCCpf(data.record.cpf ?? "");
        setCCelular(data.record.celular ?? "");
        setCEmail(data.record.email ?? "");
        setOkMsg("Registro encontrado — modo Alteração.");
      } else {
        setCModo("inclusao");
        setCId(null);
        setCNome("");
        setCCpf("");
        setCCelular("");
        setCEmail("");
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no lookup.");
      setCModo("idle");
    } finally {
      setBusy(false);
    }
  }

  async function gravarCota(e: FormEvent) {
    e.preventDefault();
    if (cModo !== "inclusao" && cModo !== "alteracao") return;
    setBusy(true);
    clearMsgs();
    try {
      const res = await fetch("/api/portal/cotas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: cExcluir ? "delete" : "save",
          excluir: cExcluir,
          grupo: Number(cGrupo),
          cota: Number(cCota),
          nome: cNome,
          cpf: cCpf,
          celular: cCelular,
          email: cEmail,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        cota?: CotaRow;
        deleted?: boolean;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha ao gravar.");
      if (cExcluir || data.deleted) {
        limparCota();
        setOkMsg("Cota excluída (soft-delete).");
        return;
      }
      if (data.cota) {
        setCModo("alteracao");
        setCId(data.cota.id);
        setCNome(data.cota.nome ?? "");
        setCCpf(data.cota.cpf ?? "");
        setCCelular(data.cota.celular ?? "");
        setCEmail(data.cota.email ?? "");
        setCExcluir(false);
        setOkMsg("Gravado.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setBusy(false);
    }
  }

  async function buscarSorteio(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearMsgs();
    setSExcluir(false);
    try {
      const res = await fetch("/api/portal/sorteios/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ concurso: Number(sConcurso) }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        found?: boolean;
        data?: string;
        premios?: SorteioRow[];
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha no lookup.");
      if (data.found && data.premios) {
        setSModo("alteracao");
        setSData(data.data ?? "");
        setSPremios(premiosFromRows(data.premios));
        setOkMsg("Concurso encontrado — modo Alteração.");
      } else {
        setSModo("inclusao");
        setSData("");
        setSPremios(emptyPremios());
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no lookup.");
      setSModo("idle");
    } finally {
      setBusy(false);
    }
  }

  async function gravarSorteio(e: FormEvent) {
    e.preventDefault();
    if (sModo !== "inclusao" && sModo !== "alteracao") return;
    setBusy(true);
    clearMsgs();
    try {
      const res = await fetch("/api/portal/sorteios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: sExcluir ? "delete" : "save",
          excluir: sExcluir,
          concurso: Number(sConcurso),
          data: sData,
          premios: sPremios.map((p) => ({
            ordempr: p.ordempr,
            premio: Number(p.premio),
            grupo1: Number(p.grupo1),
            grupo2: Number(p.grupo2),
            grupo3: Number(p.grupo3),
            grupo4: Number(p.grupo4),
            grupo5: Number(p.grupo5),
          })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sorteios?: SorteioRow[];
        deleted?: number;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha ao gravar.");
      if (sExcluir || data.deleted) {
        limparSorteio();
        setOkMsg("Concurso excluído (soft-delete).");
        return;
      }
      if (data.sorteios) {
        setSModo("alteracao");
        setSData(data.sorteios[0]?.data ?? sData);
        setSPremios(premiosFromRows(data.sorteios));
        setSExcluir(false);
        setOkMsg("Gravado.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setBusy(false);
    }
  }

  async function buscarPessoa(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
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
        setPCdpesId(null);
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
        setPCdpesId(null);
        setPMatches([]);
        const blank = emptyPessoaForm();
        if (pBy === "nome") blank.nome = pQ;
        if (pBy === "cpf") blank.cpf = pQ.replace(/\D/g, "");
        setPForm(blank);
        setOkMsg("Não encontrado — modo Inclusão.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no lookup.");
      setPModo("idle");
    } finally {
      setBusy(false);
    }
  }

  async function gravarPessoa(e: FormEvent) {
    e.preventDefault();
    if (pModo !== "inclusao" && pModo !== "alteracao") return;
    setBusy(true);
    clearMsgs();
    try {
      const res = await fetch("/api/portal/pessoas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: pExcluir ? "delete" : "save",
          excluir: pExcluir,
          cdpes_id: pCdpesId ?? undefined,
          ...pessoaFormToInput(pForm),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deleted?: boolean;
        pessoa?: PessoaLookupMatch;
        cdpesId?: number;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha ao gravar.");
      if (pExcluir || data.deleted) {
        limparPessoa();
        setOkMsg(
          "Vínculo lusefin.pessoa excluído (soft-delete). public.cdpes permanece.",
        );
        return;
      }
      if (data.pessoa) {
        fillPessoa(data.pessoa);
        setOkMsg("Gravado (public.cdpes completo + vínculo).");
      } else if (data.cdpesId) {
        setPCdpesId(data.cdpesId);
        setPModo("alteracao");
        setPExcluir(false);
        setOkMsg("Gravado.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-cadastro portal-lusefin">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Manutenção LuseFin</h2>
        <p className="portal-data-hint">
          Busca pela chave → Inclusão ou Alteração. Excluir default N (soft-delete).
        </p>
      </header>

      <div className="portal-tabs" role="tablist" aria-label="Manutenção LuseFin">
        {(
          [
            ["cotas", "Cotas"],
            ["sorteios", "Sorteios"],
            ["pessoas", "Pessoas"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "portal-tab is-active" : "portal-tab"}
            onClick={() => {
              setTab(id);
              clearMsgs();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-ok-text">{okMsg}</p> : null}

      {tab === "cotas" ? (
        <div className="portal-manut">
          <form className="portal-form-grid" onSubmit={buscarCota}>
            <label>
              Grupo
              <input
                value={cGrupo}
                onChange={(e) => setCGrupo(e.target.value)}
                inputMode="numeric"
                required
              />
            </label>
            <label>
              Cota
              <input
                value={cCota}
                onChange={(e) => setCCota(e.target.value)}
                inputMode="numeric"
                required
              />
            </label>
            <button type="submit" className="portal-btn" disabled={busy}>
              Buscar
            </button>
          </form>

          {cModo === "inclusao" || cModo === "alteracao" ? (
            <form className="portal-manut-body" onSubmit={gravarCota}>
              <p className="portal-data-hint">
                Modo: <strong>{cModo === "alteracao" ? "Alteração" : "Inclusão"}</strong>
                {cId != null ? (
                  <>
                    {" "}
                    · id <code>{cId}</code>
                  </>
                ) : null}
              </p>
              <div className="portal-form-grid">
                <label>
                  Nome
                  <input
                    value={cNome}
                    onChange={(e) => setCNome(e.target.value)}
                    required
                  />
                </label>
                <label>
                  CPF
                  <input
                    value={cCpf}
                    onChange={(e) => setCCpf(e.target.value)}
                    inputMode="numeric"
                  />
                </label>
                <label>
                  Celular
                  <input
                    value={cCelular}
                    onChange={(e) => setCCelular(e.target.value)}
                  />
                </label>
                <label>
                  E-mail
                  <input
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                  />
                </label>
              </div>
              {cModo === "alteracao" ? (
                <label className="portal-excluir">
                  <input
                    type="checkbox"
                    checked={cExcluir}
                    onChange={(e) => setCExcluir(e.target.checked)}
                  />{" "}
                  Quer Excluir?
                </label>
              ) : null}
              <div className="portal-manut-actions">
                <button type="submit" className="portal-btn" disabled={busy}>
                  Gravar
                </button>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={busy}
                  onClick={limparCota}
                >
                  Limpar / Nova
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      {tab === "sorteios" ? (
        <div className="portal-manut">
          <form className="portal-form-grid" onSubmit={buscarSorteio}>
            <label>
              Concurso
              <input
                value={sConcurso}
                onChange={(e) => setSConcurso(e.target.value)}
                inputMode="numeric"
                required
              />
            </label>
            <button type="submit" className="portal-btn" disabled={busy}>
              Buscar
            </button>
          </form>

          {sModo === "inclusao" || sModo === "alteracao" ? (
            <form className="portal-sorteio-form" onSubmit={gravarSorteio}>
              <p className="portal-data-hint">
                Modo:{" "}
                <strong>{sModo === "alteracao" ? "Alteração" : "Inclusão"}</strong>
              </p>
              <div className="portal-form-grid">
                <label>
                  Data
                  <input
                    type="date"
                    value={sData}
                    onChange={(e) => setSData(e.target.value)}
                    required={!sExcluir}
                  />
                </label>
              </div>
              {!sExcluir
                ? sPremios.map((p, idx) => (
                    <fieldset key={p.ordempr} className="portal-premio-block">
                      <legend>{p.ordempr}º prêmio</legend>
                      <div className="portal-form-grid">
                        <label>
                          Prêmio
                          <input
                            value={p.premio}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSPremios((rows) =>
                                rows.map((r, i) =>
                                  i === idx ? { ...r, premio: v } : r,
                                ),
                              );
                            }}
                            inputMode="numeric"
                            required
                          />
                        </label>
                        {([1, 2, 3, 4, 5] as const).map((g) => {
                          const key = `grupo${g}` as const;
                          return (
                            <label key={key}>
                              Grupo {g}
                              <input
                                value={p[key]}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setSPremios((rows) =>
                                    rows.map((r, i) =>
                                      i === idx ? { ...r, [key]: v } : r,
                                    ),
                                  );
                                }}
                                inputMode="numeric"
                                required
                              />
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))
                : null}
              {sModo === "alteracao" ? (
                <label className="portal-excluir">
                  <input
                    type="checkbox"
                    checked={sExcluir}
                    onChange={(e) => setSExcluir(e.target.checked)}
                  />{" "}
                  Quer Excluir?
                </label>
              ) : null}
              <div className="portal-manut-actions">
                <button type="submit" className="portal-btn" disabled={busy}>
                  Gravar
                </button>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={busy}
                  onClick={limparSorteio}
                >
                  Limpar / Nova
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      {tab === "pessoas" ? (
        <div className="portal-manut">
          <form className="portal-form-grid" onSubmit={buscarPessoa}>
            <label>
              Buscar por
              <select
                value={pBy}
                onChange={(e) => {
                  setPBy(e.target.value as "cpf" | "nome");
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
              />
            </label>
            <button type="submit" className="portal-btn" disabled={busy}>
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
            <form className="portal-manut-body" onSubmit={gravarPessoa}>
              <p className="portal-data-hint">
                Modo:{" "}
                <strong>{pModo === "alteracao" ? "Alteração" : "Inclusão"}</strong>
                {pCdpesId != null ? (
                  <>
                    {" "}
                    · cdpes_id <code>{pCdpesId}</code>
                  </>
                ) : null}
                {" — "}todos os campos de <code>public.cdpes</code>
              </p>
              <PortalPessoaFields
                value={pForm}
                onChange={setPForm}
                escolarOptions={escolarOptions}
                disabled={busy}
              />
              {pModo === "alteracao" ? (
                <label className="portal-excluir">
                  <input
                    type="checkbox"
                    checked={pExcluir}
                    onChange={(e) => setPExcluir(e.target.checked)}
                  />{" "}
                  Quer Excluir? (só vínculo lusefin.pessoa — public permanece)
                </label>
              ) : null}
              <div className="portal-manut-actions">
                <button type="submit" className="portal-btn" disabled={busy}>
                  Gravar
                </button>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  disabled={busy}
                  onClick={limparPessoa}
                >
                  Limpar / Nova
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

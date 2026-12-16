"use client";

import { useState, type FormEvent } from "react";
import type { SorteioRow } from "@/lib/sorteio";
import { PortalDateInput } from "./PortalDateInput";

type Modo = "idle" | "inclusao" | "alteracao";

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

type Props = {
  onExit: () => void;
};

/** Prêmios (sorteio da Loteria Federal): concurso → inclusão/alteração; SAIR volta ao menu. */
export function PortalLusefinPremios({ onExit }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [sConcurso, setSConcurso] = useState("");
  const [sModo, setSModo] = useState<Modo>("idle");
  const [sData, setSData] = useState("");
  const [sPremios, setSPremios] = useState<PremioForm[]>(emptyPremios);
  const [sExcluir, setSExcluir] = useState(false);

  function clearMsgs() {
    setError(null);
    setOkMsg(null);
  }

  function limparSorteio() {
    setSConcurso("");
    setSModo("idle");
    setSData("");
    setSPremios(emptyPremios());
    setSExcluir(false);
    clearMsgs();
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
        setSData(data.data ? String(data.data).slice(0, 10) : "");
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
        setSData(
          data.sorteios[0]?.data
            ? String(data.sorteios[0].data).slice(0, 10)
            : sData,
        );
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

  return (
    <div className="portal-cadastro portal-lusefin">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Prêmios (sorteio)</h2>
        <p className="portal-data-hint">
          Concurso → Inclusão ou Alteração. Excluir default N (soft-delete).
        </p>
      </header>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-ok-text">{okMsg}</p> : null}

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
                  <PortalDateInput
                    value={sData}
                    onChange={setSData}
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

      <div className="portal-manut-actions">
        <button
          type="button"
          className="portal-btn portal-btn-secondary"
          onClick={onExit}
        >
          SAIR (voltar ao menu)
        </button>
      </div>
    </div>
  );
}

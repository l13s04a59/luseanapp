"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { CotaRow } from "@/lib/cota";
import type { SorteioRow } from "@/lib/sorteio";

type Tab = "cotas" | "sorteios";

type PremioForm = {
  ordempr: number;
  premio: string;
  grupo1: string;
  grupo2: string;
  grupo3: string;
  grupo4: string;
  grupo5: string;
};

const emptyCota = { nome: "", cpf: "", grupo: "", cota: "" };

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

export function PortalLusefinPanel() {
  const [tab, setTab] = useState<Tab>("cotas");
  const [cotas, setCotas] = useState<CotaRow[]>([]);
  const [sorteios, setSorteios] = useState<SorteioRow[]>([]);
  const [cotaForm, setCotaForm] = useState(emptyCota);
  const [data, setData] = useState("");
  const [concurso, setConcurso] = useState("");
  const [premios, setPremios] = useState<PremioForm[]>(emptyPremios);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, sRes] = await Promise.all([
        fetch("/api/portal/cotas", { cache: "no-store" }),
        fetch("/api/portal/sorteios", { cache: "no-store" }),
      ]);
      const cData = (await cRes.json()) as {
        ok?: boolean;
        error?: string;
        cotas?: CotaRow[];
      };
      const sData = (await sRes.json()) as {
        ok?: boolean;
        error?: string;
        sorteios?: SorteioRow[];
      };
      if (!cRes.ok || !cData.ok) {
        throw new Error(cData.error || "Falha ao carregar cotas.");
      }
      if (!sRes.ok || !sData.ok) {
        throw new Error(sData.error || "Falha ao carregar sorteios.");
      }
      setCotas(cData.cotas ?? []);
      setSorteios(sData.sorteios ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveCota(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/cotas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          nome: cotaForm.nome,
          cpf: cotaForm.cpf,
          grupo: Number(cotaForm.grupo),
          cota: Number(cotaForm.cota),
        }),
      });
      const dataJson = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !dataJson.ok) {
        throw new Error(dataJson.error || "Falha ao gravar cota.");
      }
      setCotaForm(emptyCota);
      setOkMsg("Cota gravada.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCota(id: number) {
    if (!confirm("Remover esta cota?")) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/cotas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      const dataJson = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !dataJson.ok) {
        throw new Error(dataJson.error || "Falha ao remover cota.");
      }
      setOkMsg("Cota removida.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover.");
    } finally {
      setSaving(false);
    }
  }

  async function saveSorteio(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/sorteios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          data,
          concurso: Number(concurso),
          premios: premios.map((p) => ({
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
      const dataJson = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !dataJson.ok) {
        throw new Error(dataJson.error || "Falha ao gravar sorteio.");
      }
      setData("");
      setConcurso("");
      setPremios(emptyPremios());
      setOkMsg("Sorteio gravado (5 prêmios).");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteConcurso(c: number) {
    if (!confirm(`Remover o concurso ${c} (todos os 5 prêmios)?`)) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch("/api/portal/sorteios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", concurso: c }),
      });
      const dataJson = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !dataJson.ok) {
        throw new Error(dataJson.error || "Falha ao remover concurso.");
      }
      setOkMsg(`Concurso ${c} removido.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover.");
    } finally {
      setSaving(false);
    }
  }

  const concursos = Array.from(
    new Map(
      sorteios.map((s) => [
        s.concurso,
        { concurso: s.concurso, data: s.data },
      ]),
    ).values(),
  );

  return (
    <div className="portal-cadastro portal-lusefin">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Consórcio LuseFin</h2>
        <p className="portal-data-hint">
          Cotas (<code>lusefin.cota</code> → <code>public.cdpes</code>) e sorteios
          da loteria federal (<code>lusefin.sorteio</code>, 5 prêmios × 5 grupos).
        </p>
      </header>

      <div className="portal-tabs" role="tablist" aria-label="Consórcio">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "cotas"}
          className={tab === "cotas" ? "portal-tab is-active" : "portal-tab"}
          onClick={() => setTab("cotas")}
        >
          Cotas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sorteios"}
          className={tab === "sorteios" ? "portal-tab is-active" : "portal-tab"}
          onClick={() => setTab("sorteios")}
        >
          Sorteios
        </button>
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-data-hint">{okMsg}</p> : null}
      {loading ? <p className="portal-data-hint">Carregando…</p> : null}

      {tab === "cotas" ? (
        <>
          <form className="portal-form-grid" onSubmit={saveCota}>
            <label>
              Nome
              <input
                value={cotaForm.nome}
                onChange={(e) =>
                  setCotaForm((f) => ({ ...f, nome: e.target.value }))
                }
                required
              />
            </label>
            <label>
              CPF
              <input
                value={cotaForm.cpf}
                onChange={(e) =>
                  setCotaForm((f) => ({ ...f, cpf: e.target.value }))
                }
                inputMode="numeric"
              />
            </label>
            <label>
              Grupo
              <input
                value={cotaForm.grupo}
                onChange={(e) =>
                  setCotaForm((f) => ({ ...f, grupo: e.target.value }))
                }
                inputMode="numeric"
                required
              />
            </label>
            <label>
              Cota
              <input
                value={cotaForm.cota}
                onChange={(e) =>
                  setCotaForm((f) => ({ ...f, cota: e.target.value }))
                }
                inputMode="numeric"
                required
              />
            </label>
            <button type="submit" className="portal-btn" disabled={saving}>
              Gravar cota
            </button>
          </form>

          <ul className="portal-table-list">
            {cotas.map((c) => (
              <li key={c.id}>
                <span>
                  G{c.grupo}/C{c.cota} — {c.nome ?? "—"}{" "}
                  {c.cpf ? <code>{c.cpf}</code> : null}
                </span>
                <button
                  type="button"
                  className="portal-linkish"
                  disabled={saving}
                  onClick={() => void deleteCota(c.id)}
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <form className="portal-sorteio-form" onSubmit={saveSorteio}>
            <div className="portal-form-grid">
              <label>
                Data
                <input
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  required
                />
              </label>
              <label>
                Concurso
                <input
                  value={concurso}
                  onChange={(e) => setConcurso(e.target.value)}
                  inputMode="numeric"
                  required
                />
              </label>
            </div>

            {premios.map((p, idx) => (
              <fieldset key={p.ordempr} className="portal-premio-block">
                <legend>
                  {p.ordempr}º prêmio
                </legend>
                <div className="portal-form-grid">
                  <label>
                    Prêmio
                    <input
                      value={p.premio}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPremios((rows) =>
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
                            setPremios((rows) =>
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
            ))}

            <button type="submit" className="portal-btn" disabled={saving}>
              Gravar sorteio (5 prêmios)
            </button>
          </form>

          <ul className="portal-table-list">
            {concursos.map((c) => (
              <li key={c.concurso}>
                <span>
                  Concurso <code>{c.concurso}</code> — {c.data}
                </span>
                <button
                  type="button"
                  className="portal-linkish"
                  disabled={saving}
                  onClick={() => void deleteConcurso(c.concurso)}
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

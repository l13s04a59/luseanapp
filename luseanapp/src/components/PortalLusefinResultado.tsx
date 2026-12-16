"use client";

import { Fragment, useState, type FormEvent } from "react";
import type { ResultadoLinha, ResultadoPremio } from "@/lib/sorteio";
import { PortalDateInput } from "./PortalDateInput";

type Props = {
  onExit: () => void;
};

type ResultadoResponse = {
  ok?: boolean;
  error?: string;
  titulo?: string;
  data?: string;
  concurso?: number;
  premios?: ResultadoPremio[];
  linhas?: ResultadoLinha[];
};

/** Consulta resultado: data (título) + concurso → listagem de cotas × distâncias. */
export function PortalLusefinResultado({ onExit }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [data, setData] = useState("");
  const [concurso, setConcurso] = useState("");
  const [titulo, setTitulo] = useState<string | null>(null);
  const [premios, setPremios] = useState<ResultadoPremio[]>([]);
  const [linhas, setLinhas] = useState<ResultadoLinha[]>([]);

  function clearMsgs() {
    setError(null);
    setOkMsg(null);
  }

  function limpar() {
    setData("");
    setConcurso("");
    setTitulo(null);
    setPremios([]);
    setLinhas([]);
    clearMsgs();
  }

  async function consultar(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearMsgs();
    setTitulo(null);
    setPremios([]);
    setLinhas([]);
    try {
      const res = await fetch("/api/portal/sorteios/resultado", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          data,
          concurso: Number(concurso),
        }),
      });
      const body = (await res.json()) as ResultadoResponse;
      if (!res.ok || !body.ok) {
        throw new Error(body.error || "Falha na consulta.");
      }
      setTitulo(body.titulo ?? null);
      setPremios(body.premios ?? []);
      setLinhas(body.linhas ?? []);
      setOkMsg(
        `${body.linhas?.length ?? 0} cota(s) ativa(s) · concurso ${body.concurso}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na consulta.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-cadastro portal-lusefin portal-lusefin-resultado">
      <header className="portal-cadastro-head">
        <h2 className="portal-data-title">Resultado / Consulta sorteio</h2>
        <p className="portal-data-hint">
          Informe a data do sorteio (título da listagem) e o número do concurso.
          Os prêmios vêm de <code>lusefin.sorteio</code> pelo concurso.
        </p>
      </header>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {okMsg ? <p className="portal-ok-text">{okMsg}</p> : null}

      <div className="portal-manut">
        <form className="portal-form-grid" onSubmit={consultar}>
          <label className="portal-login-field">
            Data do sorteio
            <PortalDateInput
              value={data}
              onChange={setData}
              required
              disabled={busy}
            />
          </label>
          <label className="portal-login-field">
            Número do concurso
            <input
              value={concurso}
              onChange={(e) => setConcurso(e.target.value)}
              inputMode="numeric"
              required
              disabled={busy}
            />
          </label>
          <button type="submit" className="portal-btn" disabled={busy}>
            Consultar
          </button>
          <button
            type="button"
            className="portal-btn portal-btn-secondary"
            disabled={busy}
            onClick={limpar}
          >
            Limpar
          </button>
        </form>
      </div>

      {titulo ? (
        <section className="portal-resultado" aria-live="polite">
          <h3 className="portal-resultado-titulo">{titulo}</h3>

          {premios.length > 0 ? (
            <p className="portal-data-hint portal-resultado-premios">
              Números sorteados:{" "}
              {premios.map((p, idx) => (
                <span key={p.ordempr} className="portal-resultado-premio-chip">
                  {idx > 0 ? " · " : null}
                  {p.ordempr}º&nbsp;<strong>{p.premio}</strong>
                  <span className="portal-field-hint">
                    {" "}
                    (últ.4={String(p.ultimos4).padStart(4, "0")})
                  </span>
                </span>
              ))}
            </p>
          ) : null}

          {linhas.length === 0 ? (
            <p className="portal-data-hint">Nenhuma cota ativa cadastrada.</p>
          ) : (
            <div className="portal-resultado-scroll">
              <table className="portal-resultado-table">
                <thead>
                  <tr>
                    <th scope="col">Consorciado</th>
                    <th scope="col">Grupo</th>
                    <th scope="col">Cota</th>
                    {premios.map((p) => (
                      <Fragment key={`h${p.ordempr}`}>
                        <th scope="col">{p.ordempr}º nº</th>
                        <th scope="col">{p.ordempr}º dist.</th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((linha) => (
                    <tr key={linha.id}>
                      <td>{linha.nome}</td>
                      <td className="portal-resultado-num">{linha.grupo}</td>
                      <td className="portal-resultado-num">{linha.cota}</td>
                      {linha.premios.map((premio, i) => (
                        <Fragment key={`${linha.id}-${i}`}>
                          <td className="portal-resultado-num">{premio}</td>
                          <td className="portal-resultado-num portal-resultado-dist">
                            {linha.distancias[i]}
                          </td>
                        </Fragment>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <div className="portal-manut-actions">
        <button
          type="button"
          className="portal-btn portal-btn-secondary"
          onClick={onExit}
          disabled={busy}
        >
          SAIR (voltar ao menu)
        </button>
      </div>
    </div>
  );
}

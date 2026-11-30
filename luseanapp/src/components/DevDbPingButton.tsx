"use client";

import { useRef, useState } from "react";

type PingOk = {
  ok: true;
  database: string;
  schema: string;
  host: string | null;
  source: string | null;
  luseanSet: boolean;
  migrationsApplied: number | null;
};

type PingFail = {
  ok: false;
  error?: string;
  host?: string | null;
  schema?: string;
  database?: string;
  source?: string | null;
};

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; text: string }
  | { kind: "error"; text: string };

/**
 * Controle só para desenvolvimento: testa LUSEAN_URL / migrate.
 * Não é formulário — não grava reclamante.
 */
export function DevDbPingButton() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showBrief(next: Status) {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    setStatus(next);
    if (next.kind === "success" || next.kind === "error") {
      clearTimer.current = setTimeout(() => setStatus({ kind: "idle" }), 6000);
    }
  }

  async function ping() {
    showBrief({ kind: "loading" });
    try {
      const res = await fetch("/api/db-ping", { method: "GET", cache: "no-store" });
      const data = (await res.json()) as PingOk | PingFail;
      if (!res.ok || !data.ok) {
        const fail = data as PingFail;
        const bits = [
          fail.error || "Falha no ping",
          fail.host ? `host=${fail.host}` : null,
          fail.schema ? `schema=${fail.schema}` : null,
        ].filter(Boolean);
        showBrief({ kind: "error", text: bits.join(" · ") });
        return;
      }
      const ok = data as PingOk;
      const bits = [
        "OK",
        ok.host ? `host=${ok.host}` : "host=(local)",
        `schema=${ok.schema}`,
        ok.source ? `source=${ok.source}` : null,
        ok.migrationsApplied != null
          ? `migrations=${ok.migrationsApplied}`
          : null,
        ok.database,
      ].filter(Boolean);
      showBrief({ kind: "success", text: bits.join(" · ") });
    } catch (err) {
      showBrief({
        kind: "error",
        text: err instanceof Error ? err.message : "Falha de rede no ping",
      });
    }
  }

  return (
    <div className="dev-db-ping" aria-label="Controle de desenvolvimento">
      <p className="dev-db-ping-label">Desenvolvimento</p>
      <button
        type="button"
        className="btn btn-dev"
        onClick={ping}
        disabled={status.kind === "loading"}
      >
        {status.kind === "loading"
          ? "Conectando…"
          : "Testar conexão / migrate (DB)"}
      </button>
      {status.kind === "success" || status.kind === "error" ? (
        <p
          className={
            status.kind === "success"
              ? "dev-db-ping-status is-ok"
              : "dev-db-ping-status is-fail"
          }
          role="status"
        >
          {status.text}
        </p>
      ) : null}
    </div>
  );
}

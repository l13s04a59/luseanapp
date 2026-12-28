"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type MouseEvent } from "react";

const COVER_PATH = "/portal/lusefin";

const COVER_BLOCKS = [
  "PREVIDÊNCIA E SEGURO INTERNACIONAL",
  "CONSÓRCIOS",
  "CONSULTORIA E ESTRATÉGIA FINANCEIRA",
] as const;

function stayOnCover(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault();
}

export function LusefinCover() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          login,
          password,
          expectedSchema: "lusefin",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        redirect?: string;
      };
      if (!res.ok) {
        setError(data.error || "Falha no login.");
        return;
      }
      router.replace(data.redirect || COVER_PATH);
      router.refresh();
    } catch {
      setError("Não foi possível conectar. Tente de novo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="lf-cover">
      <div className="lf-cover-stack">
        <img
          src="/casarotaria/lusean-logo.png"
          alt="LUSEAN Tecnologia e Negócios Ltda"
          className="lf-cover-lusean"
        />

        <nav className="lf-cover-blocks" aria-label="Áreas LuseFin">
          {COVER_BLOCKS.map((label) => (
            <a
              key={label}
              href="#"
              className="lf-cover-block"
              onClick={stayOnCover}
            >
              {label}
            </a>
          ))}
        </nav>

        <form className="lf-cover-form" onSubmit={onSubmit} noValidate>
          <label className="lf-cover-field">
            <span className="sr-only">Login</span>
            <input
              name="login"
              autoComplete="username"
              inputMode="email"
              placeholder="Login"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
              disabled={pending}
            />
          </label>

          <label className="lf-cover-field">
            <span className="sr-only">Senha</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={pending}
            />
          </label>
          <button className="lf-cover-submit" type="submit" disabled={pending}>
            {pending ? "Entrando…" : "Entrar"}
          </button>

          {error ? (
            <p className="lf-cover-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  );
}

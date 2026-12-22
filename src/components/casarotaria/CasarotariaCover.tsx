"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const COVER_PATH = "/portal/casarotaria";

export function CasarotariaCover() {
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
          expectedSchema: "casarotaria",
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
    <main className="cr-cover">
      <div className="cr-cover-stack">
        <img
          src="/casarotaria/lusean-mono.png"
          alt="LUSEAN Tecnologia e Negócios Ltda"
          className="cr-cover-lusean"
        />

        <div className="cr-cover-rotary">
          <img
            src="/casarotaria/rotary-wheel.jpg"
            alt="Rotary International"
            width={225}
            height={222}
            className="cr-cover-wheel"
          />
          <div className="cr-cover-rotary-text">
            <p className="cr-cover-title">Casa Rotária</p>
            <p className="cr-cover-sub">Gestão compartilhada</p>
          </div>
        </div>

        <form className="cr-cover-form" onSubmit={onSubmit} noValidate>
          <label className="cr-cover-field">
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

          <div className="cr-cover-password-row">
            <label className="cr-cover-field">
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
            <button className="cr-cover-submit" type="submit" disabled={pending}>
              {pending ? "Entrando…" : "Entrar"}
            </button>
          </div>

          {error ? (
            <p className="cr-cover-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>
    </main>
  );
}

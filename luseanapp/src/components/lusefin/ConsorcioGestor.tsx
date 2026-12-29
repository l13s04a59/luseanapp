"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { CotaRow } from "@/lib/cota";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import type { ResultadoLinha, SorteioRow } from "@/lib/sorteio";
import {
  emptyEmpresaForm,
  empresaFormToInput,
  PortalEmpresaFields,
  type EmpresaFormState,
} from "../PortalEmpresaFields";
import {
  emptyPessoaForm,
  pessoaFormToInput,
  PortalPessoaFields,
  usePessoaLookups,
  type PessoaFormState,
} from "../PortalPessoaFields";
import {
  digitsOfNumero,
  fmtDateBr,
  fmtDateTimeBr,
  fmtInt,
  fmtMoney,
  tipoLabel,
} from "./format";

type Tab = "listagem" | "cotistas" | "sorteios";
type Tipo = "F" | "J";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || "Falha na requisição.");
  }
  return data;
}

function IconPencil() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
    </svg>
  );
}

function IconLogout() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function ConsorcioGestor({ login }: { login: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("listagem");
  const [listagemSeed, setListagemSeed] = useState<{
    concurso: string;
    numero: string;
  } | null>(null);
  const clearListagemSeed = useCallback(() => setListagemSeed(null), []);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/portal/lusefin");
    router.refresh();
  }

  return (
    <div className="cg-page">
      <header className="cg-nav">
        <strong className="cg-brand">ConsórcioGestor</strong>
        <nav className="cg-nav-links" aria-label="Menu">
          {(
            [
              ["listagem", "Listagem"],
              ["cotistas", "Cotistas"],
              ["sorteios", "Sorteios"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? "cg-nav-link is-active" : "cg-nav-link"}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="cg-nav-user">
          <span>{login}</span>
          <button type="button" className="cg-icon-btn" onClick={sair} aria-label="Sair">
            <IconLogout />
          </button>
        </div>
      </header>

      <main className="cg-main">
        {tab === "listagem" ? (
          <ListagemView seed={listagemSeed} onSeedUsed={clearListagemSeed} />
        ) : null}
        {tab === "cotistas" ? <CotistasView /> : null}
        {tab === "sorteios" ? (
          <SorteiosView
            onGerarListagem={(s) => {
              setListagemSeed({
                concurso: fmtInt(s.concurso),
                numero: fmtInt(s.numero_sorteado),
              });
              setTab("listagem");
            }}
          />
        ) : null}
      </main>
    </div>
  );
}

function ListagemView({
  seed,
  onSeedUsed,
}: {
  seed: { concurso: string; numero: string } | null;
  onSeedUsed: () => void;
}) {
  const [concurso, setConcurso] = useState("");
  const [numero, setNumero] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    concurso: number;
    numero_sorteado: number;
    ultimos4: number;
    linhas: ResultadoLinha[];
  } | null>(null);
  const seedApplied = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (seed) {
          seedApplied.current = true;
          setConcurso(seed.concurso);
          setNumero(seed.numero);
          const data = await apiJson<{
            ok: true;
            concurso: number;
            numero_sorteado: number;
            ultimos4: number;
            linhas: ResultadoLinha[];
          }>("/api/portal/sorteios/resultado", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ concurso: seed.concurso }),
          });
          if (cancelled) return;
          setResultado(data);
          setConcurso(fmtInt(data.concurso));
          setNumero(fmtInt(data.numero_sorteado));
          onSeedUsed();
          return;
        }
        if (seedApplied.current) return;
        const data = await apiJson<{
          ok: true;
          ultimo: SorteioRow | null;
        }>("/api/portal/sorteios");
        if (cancelled) return;
        if (data.ultimo) {
          setConcurso(fmtInt(data.ultimo.concurso));
          setNumero(fmtInt(data.ultimo.numero_sorteado));
        }
      } catch (err) {
        if (!cancelled && seed) {
          setError(err instanceof Error ? err.message : "Falha ao gerar listagem.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [seed, onSeedUsed]);

  async function gerar(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await apiJson<{
        ok: true;
        concurso: number;
        numero_sorteado: number;
        ultimos4: number;
        linhas: ResultadoLinha[];
      }>("/api/portal/sorteios/resultado", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ concurso }),
      });
      setResultado(data);
      setConcurso(fmtInt(data.concurso));
      setNumero(fmtInt(data.numero_sorteado));
    } catch (err) {
      setResultado(null);
      setError(err instanceof Error ? err.message : "Falha ao gerar listagem.");
    } finally {
      setBusy(false);
    }
  }

  const digits = resultado ? digitsOfNumero(resultado.numero_sorteado) : [];

  return (
    <div className="cg-stack">
      <section className="cg-hero">
        <h1>Quem está mais perto do número sorteado?</h1>
        <form className="cg-hero-form" onSubmit={gerar}>
          <label>
            Número do concurso
            <input
              value={concurso}
              onChange={(e) => setConcurso(e.target.value)}
              inputMode="numeric"
              placeholder="61.190"
            />
          </label>
          <label>
            Número sorteado
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              inputMode="numeric"
              placeholder="55.503"
            />
          </label>
          <button type="submit" className="cg-btn-green" disabled={busy}>
            Gerar listagem →
          </button>
        </form>
        {error ? <p className="cg-hero-error">{error}</p> : null}
        {resultado ? (
          <div className="cg-digits" aria-label="Dígitos do número sorteado">
            {digits.map((d, i) => {
              const used = i >= digits.length - 4;
              return (
                <span key={`${d}-${i}`} className={used ? "cg-digit is-used" : "cg-digit"}>
                  {d}
                </span>
              );
            })}
            <p>Número usado na distância: {fmtInt(resultado.ultimos4)}</p>
          </div>
        ) : (
          <p className="cg-hero-note">
            A distância é calculada entre a cota e os 4 últimos dígitos do número
            sorteado.
          </p>
        )}
      </section>

      {resultado ? (
        <section className="cg-result">
          <h2>Confira quem ficou mais perto!</h2>
          <div className="cg-table-wrap">
            <table className="cg-table">
              <thead>
                <tr>
                  <th>Cotista</th>
                  <th>Grupo</th>
                  <th>Cota</th>
                  <th>Concurso</th>
                  <th>Sorteado</th>
                  <th>Distância</th>
                </tr>
              </thead>
              <tbody>
                {resultado.linhas.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.nome}{" "}
                      <span className="cg-muted">{tipoLabel(l.tipocad)}</span>
                    </td>
                    <td>{fmtInt(l.grupo)}</td>
                    <td>{fmtInt(l.cota)}</td>
                    <td>{fmtInt(l.concurso)}</td>
                    <td>{fmtInt(l.sorteado)}</td>
                    <td className="cg-dist">{fmtInt(l.distancia)}</td>
                  </tr>
                ))}
                {resultado.linhas.length === 0 ? (
                  <tr>
                    <td colSpan={6}>Nenhum cotista ativo.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function CotistasView() {
  const { escolarOptions, estcivOptions } = usePessoaLookups();
  const [rows, setRows] = useState<CotaRow[]>([]);
  const [q, setQ] = useState("");
  const [excluidos, setExcluidos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<CotaRow | "new" | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (excluidos) params.set("excluidos", "1");
    const data = await apiJson<{ ok: true; cotas: CotaRow[] }>(
      `/api/portal/cotas?${params.toString()}`,
    );
    setRows(data.cotas);
  }, [q, excluidos]);

  useEffect(() => {
    load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : "Falha ao listar cotistas."),
    );
  }, [load]);

  async function excluir(row: CotaRow) {
    if (!window.confirm("Excluir este cotista?")) return;
    setError(null);
    try {
      await apiJson("/api/portal/cotas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "inativar", id: row.id }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir.");
    }
  }

  return (
    <section>
      <div className="cg-head">
        <h1>Cotistas</h1>
        <button type="button" className="cg-btn-blue" onClick={() => setEditor("new")}>
          + Novo cotista
        </button>
      </div>
      <div className="cg-toolbar">
        <label className="cg-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por grupo ou cota"
          />
        </label>
        <label className="cg-switch">
          <input
            type="checkbox"
            checked={excluidos}
            onChange={(e) => setExcluidos(e.target.checked)}
          />
          <span className="cg-switch-ui" aria-hidden />
          Mostrar excluídos
        </label>
      </div>
      {error ? <p className="cg-alert">{error}</p> : null}
      <div className="cg-table-wrap">
        <table className="cg-table">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Grupo</th>
              <th>Cota</th>
              <th>Renda</th>
              <th>Parcela</th>
              <th>Crédito</th>
              <th>Criado em</th>
              <th>Criado por</th>
              <th>Excluído</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.is_deleted === "t" ? "is-deleted" : undefined}>
                <td>{r.nome || "(sem nome)"}</td>
                <td>{r.tipocad}</td>
                <td>{fmtInt(r.grupo)}</td>
                <td>{fmtInt(r.cota)}</td>
                <td>{fmtMoney(r.renda)}</td>
                <td>{fmtMoney(r.parcela)}</td>
                <td>{fmtMoney(r.credito)}</td>
                <td>{fmtDateTimeBr(r.created_at)}</td>
                <td>{(r.created_by || "").toUpperCase()}</td>
                <td>{r.is_deleted === "t" ? "Sim" : "Não"}</td>
                <td className="cg-row-actions">
                  {r.is_deleted === "f" ? (
                    <>
                      <button type="button" className="cg-icon-btn" onClick={() => setEditor(r)} aria-label="Editar">
                        <IconPencil />
                      </button>
                      <button type="button" className="cg-icon-btn" onClick={() => excluir(r)} aria-label="Excluir">
                        <IconTrash />
                      </button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={11}>Nenhum cotista encontrado.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {editor ? (
        <CotistaModal
          initial={editor === "new" ? null : editor}
          escolarOptions={escolarOptions}
          estcivOptions={estcivOptions}
          onClose={() => setEditor(null)}
          onSaved={async () => {
            setEditor(null);
            await load();
          }}
        />
      ) : null}
    </section>
  );
}

function CotistaModal({
  initial,
  escolarOptions,
  estcivOptions,
  onClose,
  onSaved,
}: {
  initial: CotaRow | null;
  escolarOptions: { id: number; escol: string }[];
  estcivOptions: { id: number; eciv: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [tipo, setTipo] = useState<Tipo>(initial?.tipocad ?? "F");
  const [cdcadId, setCdcadId] = useState<number | null>(initial?.cdcad_id ?? null);
  const [nome, setNome] = useState(initial?.nome ?? "");
  const [busca, setBusca] = useState("");
  const [matches, setMatches] = useState<(PessoaLookupMatch | LinkedEmpresa)[]>([]);
  const [cadastroForm, setCadastroForm] = useState<"none" | "pessoa" | "empresa">(
    "none",
  );
  const [pessoaForm, setPessoaForm] = useState<PessoaFormState>(emptyPessoaForm);
  const [empresaForm, setEmpresaForm] = useState<EmpresaFormState>(emptyEmpresaForm);
  const [grupo, setGrupo] = useState(initial ? fmtInt(initial.grupo) : "");
  const [cota, setCota] = useState(initial ? fmtInt(initial.cota) : "");
  const [renda, setRenda] = useState(initial ? fmtMoney(initial.renda) : "");
  const [parcela, setParcela] = useState(initial ? fmtMoney(initial.parcela) : "");
  const [credito, setCredito] = useState(initial ? fmtMoney(initial.credito) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const precisaCadastro = !cdcadId;

  function escolherTipo(next: Tipo) {
    setTipo(next);
    if (!initial || next !== initial.tipocad) {
      setCdcadId(null);
      setNome("");
      setMatches([]);
      setCadastroForm("none");
    } else {
      setCdcadId(initial.cdcad_id);
      setNome(initial.nome ?? "");
    }
  }

  async function buscarCadastro() {
    setBusy(true);
    setError(null);
    try {
      const digits = busca.replace(/\D/g, "");
      const by =
        tipo === "F"
          ? digits.length >= 11
            ? "cpf"
            : "nome"
          : digits.length >= 14
            ? "cnpj"
            : "nome";
      const data = await apiJson<{
        ok: true;
        modo: "inclusao" | "alteracao" | "lista";
        matches: (PessoaLookupMatch | LinkedEmpresa)[];
      }>("/api/portal/lusefin/entidades/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tipo, by, q: busca }),
      });
      if (data.matches.length === 0) {
        setMatches([]);
        setCadastroForm(tipo === "F" ? "pessoa" : "empresa");
        if (tipo === "F") {
          setPessoaForm({
            ...emptyPessoaForm(),
            nome: by === "nome" ? busca : "",
            cpf: by === "cpf" ? busca : "",
          });
        } else {
          setEmpresaForm({
            ...emptyEmpresaForm(),
            razao_social: by === "nome" ? busca : "",
            cnpj: by === "cnpj" ? busca : "",
          });
        }
        return;
      }
      if (data.matches.length === 1) {
        selecionar(data.matches[0]!);
        return;
      }
      setMatches(data.matches);
      setCadastroForm("none");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    } finally {
      setBusy(false);
    }
  }

  function selecionar(m: PessoaLookupMatch | LinkedEmpresa) {
    if (tipo === "F") {
      const p = m as PessoaLookupMatch;
      setCdcadId(p.cdpes_id);
      setNome(p.nome || "(sem nome)");
    } else {
      const e = m as LinkedEmpresa;
      setCdcadId(e.cdemp_id);
      setNome(e.razao_social || e.nome_fantasia || "(sem nome)");
    }
    setMatches([]);
    setCadastroForm("none");
  }

  async function gravarCadastro() {
    setBusy(true);
    setError(null);
    try {
      const body =
        tipo === "F"
          ? { tipo: "F", ...pessoaFormToInput(pessoaForm) }
          : { tipo: "J", ...empresaFormToInput(empresaForm) };
      const data = await apiJson<{
        ok: true;
        cdcadId: number;
        pessoa?: { nome?: string | null };
        empresa?: { razao_social?: string | null; nome_fantasia?: string | null };
      }>("/api/portal/lusefin/entidades", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      setCdcadId(data.cdcadId);
      setNome(
        tipo === "F"
          ? data.pessoa?.nome || pessoaForm.nome || "(sem nome)"
          : data.empresa?.razao_social ||
              data.empresa?.nome_fantasia ||
              empresaForm.razao_social ||
              "(sem nome)",
      );
      setCadastroForm("none");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar cadastro.");
    } finally {
      setBusy(false);
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!cdcadId) {
      setError("Localize ou cadastre a pessoa ou empresa.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiJson("/api/portal/cotas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: initial?.id,
          tipocad: tipo,
          cdcad_id: cdcadId,
          grupo,
          cota,
          renda,
          parcela,
          credito,
        }),
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cg-modal-back" role="presentation" onClick={onClose}>
      <div
        className="cg-modal"
        role="dialog"
        aria-labelledby="cg-cotista-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="cg-modal-close" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <h2 id="cg-cotista-title">{initial ? "Editar cotista" : "Novo cotista"}</h2>
        <p className="cg-modal-lead">Todos os campos são obrigatórios.</p>
        <form onSubmit={salvar}>
          <p className="cg-label">Tipo de cadastro</p>
          <div className="cg-tipo">
            <button
              type="button"
              className={tipo === "F" ? "is-active" : undefined}
              onClick={() => escolherTipo("F")}
            >
              Física
            </button>
            <button
              type="button"
              className={tipo === "J" ? "is-active" : undefined}
              onClick={() => escolherTipo("J")}
            >
              Jurídica
            </button>
          </div>

          {precisaCadastro ? (
            <div className="cg-cadastro">
              <label className="cg-field">
                {tipo === "F" ? "Buscar pessoa por nome ou CPF" : "Buscar empresa por razão social ou CNPJ"}
                <div className="cg-inline">
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder={tipo === "F" ? "Nome ou CPF" : "Razão social ou CNPJ"}
                  />
                  <button type="button" className="cg-btn-blue" onClick={buscarCadastro} disabled={busy}>
                    Buscar
                  </button>
                </div>
              </label>
              {matches.length > 0 ? (
                <ul className="cg-match-list">
                  {matches.map((m) => {
                    const id = tipo === "F" ? (m as PessoaLookupMatch).cdpes_id : (m as LinkedEmpresa).cdemp_id;
                    const label =
                      tipo === "F"
                        ? (m as PessoaLookupMatch).nome
                        : (m as LinkedEmpresa).razao_social || (m as LinkedEmpresa).nome_fantasia;
                    return (
                      <li key={id}>
                        <button type="button" onClick={() => selecionar(m)}>
                          {label || "(sem nome)"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {cadastroForm === "pessoa" ? (
                <div className="cg-public-form">
                  <p>Cadastro não encontrado. Preencha a ficha da pessoa.</p>
                  <PortalPessoaFields
                    value={pessoaForm}
                    onChange={setPessoaForm}
                    escolarOptions={escolarOptions}
                    estcivOptions={estcivOptions}
                  />
                  <button type="button" className="cg-btn-blue" onClick={gravarCadastro} disabled={busy}>
                    Gravar pessoa
                  </button>
                </div>
              ) : null}
              {cadastroForm === "empresa" ? (
                <div className="cg-public-form">
                  <p>Cadastro não encontrado. Preencha a ficha da empresa.</p>
                  <PortalEmpresaFields value={empresaForm} onChange={setEmpresaForm} />
                  <button type="button" className="cg-btn-blue" onClick={gravarCadastro} disabled={busy}>
                    Gravar empresa
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="cg-cadastro-ok">
              {tipo === "F" ? "Pessoa" : "Empresa"}: <strong>{nome || "(sem nome)"}</strong>
            </p>
          )}

          <div className="cg-grid-2">
            <label className="cg-field">
              Grupo
              <input value={grupo} onChange={(e) => setGrupo(e.target.value)} required />
            </label>
            <label className="cg-field">
              Cota
              <input value={cota} onChange={(e) => setCota(e.target.value)} required />
            </label>
            <label className="cg-field">
              Renda (R$)
              <input value={renda} onChange={(e) => setRenda(e.target.value)} required />
            </label>
            <label className="cg-field">
              Valor da parcela (R$)
              <input value={parcela} onChange={(e) => setParcela(e.target.value)} required />
            </label>
            <label className="cg-field">
              Crédito (R$)
              <input value={credito} onChange={(e) => setCredito(e.target.value)} required />
            </label>
          </div>
          {error ? <p className="cg-alert">{error}</p> : null}
          <div className="cg-modal-actions">
            <button type="button" className="cg-btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="cg-btn-blue" disabled={busy}>
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SorteiosView({
  onGerarListagem,
}: {
  onGerarListagem: (s: SorteioRow) => void;
}) {
  const [rows, setRows] = useState<SorteioRow[]>([]);
  const [q, setQ] = useState("");
  const [excluidos, setExcluidos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<SorteioRow | "new" | null>(null);
  const [ultimo, setUltimo] = useState<SorteioRow | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (excluidos) params.set("excluidos", "1");
    const data = await apiJson<{
      ok: true;
      sorteios: SorteioRow[];
      ultimo: SorteioRow | null;
    }>(`/api/portal/sorteios?${params.toString()}`);
    setRows(data.sorteios);
    setUltimo(data.ultimo);
  }, [q, excluidos]);

  useEffect(() => {
    load().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : "Falha ao listar sorteios."),
    );
  }, [load]);

  async function excluir(row: SorteioRow) {
    if (!window.confirm("Excluir este sorteio?")) return;
    setError(null);
    try {
      await apiJson("/api/portal/sorteios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", id: row.id }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir.");
    }
  }

  const prefill = useMemo(() => ultimo, [ultimo]);

  return (
    <section>
      <div className="cg-head">
        <h1>Sorteios</h1>
        <button type="button" className="cg-btn-blue" onClick={() => setEditor("new")}>
          + Novo sorteio
        </button>
      </div>
      <div className="cg-toolbar">
        <label className="cg-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por concurso ou número"
          />
        </label>
        <label className="cg-switch">
          <input
            type="checkbox"
            checked={excluidos}
            onChange={(e) => setExcluidos(e.target.checked)}
          />
          <span className="cg-switch-ui" aria-hidden />
          Mostrar excluídos
        </label>
      </div>
      {error ? <p className="cg-alert">{error}</p> : null}
      <div className="cg-table-wrap">
        <table className="cg-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Concurso</th>
              <th>Número sorteado</th>
              <th>Criado por</th>
              <th>Excluído</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.is_deleted === "t" ? "is-deleted" : undefined}>
                <td>{fmtDateBr(r.data)}</td>
                <td>{fmtInt(r.concurso)}</td>
                <td>{fmtInt(r.numero_sorteado)}</td>
                <td>{(r.created_by || "").toUpperCase()}</td>
                <td>{r.is_deleted === "t" ? "Sim" : "Não"}</td>
                <td className="cg-row-actions">
                  {r.is_deleted === "f" ? (
                    <>
                      <button type="button" className="cg-link" onClick={() => onGerarListagem(r)}>
                        Gerar listagem
                      </button>
                      <button type="button" className="cg-icon-btn" onClick={() => setEditor(r)} aria-label="Editar">
                        <IconPencil />
                      </button>
                      <button type="button" className="cg-icon-btn" onClick={() => excluir(r)} aria-label="Excluir">
                        <IconTrash />
                      </button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6}>Nenhum sorteio encontrado.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {editor ? (
        <SorteioModal
          initial={editor === "new" ? null : editor}
          prefill={editor === "new" ? prefill : null}
          onClose={() => setEditor(null)}
          onSaved={async () => {
            setEditor(null);
            await load();
          }}
        />
      ) : null}
    </section>
  );
}

function SorteioModal({
  initial,
  prefill,
  onClose,
  onSaved,
}: {
  initial: SorteioRow | null;
  prefill: SorteioRow | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [data, setData] = useState(initial?.data?.slice(0, 10) ?? "");
  const [concurso, setConcurso] = useState(
    initial ? fmtInt(initial.concurso) : prefill ? fmtInt(prefill.concurso) : "",
  );
  const [numero, setNumero] = useState(
    initial
      ? fmtInt(initial.numero_sorteado)
      : prefill
        ? fmtInt(prefill.numero_sorteado)
        : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson("/api/portal/sorteios", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: initial?.id,
          data,
          concurso,
          numero_sorteado: numero,
        }),
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cg-modal-back" role="presentation" onClick={onClose}>
      <div
        className="cg-modal cg-modal-sm"
        role="dialog"
        aria-labelledby="cg-sorteio-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="cg-modal-close" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <h2 id="cg-sorteio-title">{initial ? "Editar sorteio" : "Novo sorteio"}</h2>
        <p className="cg-modal-lead">Todos os campos são obrigatórios.</p>
        <form onSubmit={salvar}>
          <div className="cg-grid-2">
            <label className="cg-field">
              Data
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
            </label>
            <label className="cg-field">
              Número do concurso
              <input value={concurso} onChange={(e) => setConcurso(e.target.value)} required />
            </label>
            <label className="cg-field">
              Número sorteado
              <input value={numero} onChange={(e) => setNumero(e.target.value)} required />
            </label>
          </div>
          {error ? <p className="cg-alert">{error}</p> : null}
          <div className="cg-modal-actions">
            <button type="button" className="cg-btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="cg-btn-blue" disabled={busy}>
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

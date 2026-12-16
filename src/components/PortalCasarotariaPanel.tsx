"use client";

import { useCallback, useEffect, useState } from "react";
import type { AgendaRow } from "@/lib/casarotaria-agenda";
import type { AssociadoRow } from "@/lib/casarotaria-associado";
import type { ClubeRow } from "@/lib/casarotaria-clube";
import type { ContaRow } from "@/lib/casarotaria-conta";
import type { DoacaoRow } from "@/lib/casarotaria-doacao";
import type { FamiliarRow } from "@/lib/casarotaria-familiar";
import type { InfobancRow } from "@/lib/casarotaria-infobanc";
import type { LancamentoRow } from "@/lib/casarotaria-lancamento";
import type { EntradaProdutoRow } from "@/lib/casarotaria-produto";
import { CasarotariaAgenda } from "./casarotaria/CasarotariaAgenda";
import { CasarotariaAssociados } from "./casarotaria/CasarotariaAssociados";
import { CasarotariaClubes } from "./casarotaria/CasarotariaClubes";
import { CasarotariaDoacoes } from "./casarotaria/CasarotariaDoacoes";
import { CasarotariaEmpresas } from "./casarotaria/CasarotariaEmpresas";
import { CasarotariaFamiliares } from "./casarotaria/CasarotariaFamiliares";
import { CasarotariaFinanceiro } from "./casarotaria/CasarotariaFinanceiro";
import { CasarotariaInfobanc } from "./casarotaria/CasarotariaInfobanc";
import { CasarotariaPessoas } from "./casarotaria/CasarotariaPessoas";
import { CasarotariaProdutos } from "./casarotaria/CasarotariaProdutos";
import {
  CasarotariaKpis,
  CasarotariaLogoutButton,
  CasarotariaNav,
  IconBoxCheck,
  IconCalendar,
  IconHeartHand,
  IconWallet,
  type CasarotariaTab,
} from "./casarotaria/CasarotariaUi";
import { fmtMoney } from "./casarotaria/format";

export function PortalCasarotariaPanel() {
  const [tab, setTab] = useState<CasarotariaTab>("pessoas");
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
  const [produtos, setProdutos] = useState<EntradaProdutoRow[]>([]);

  const clearMsgs = () => {
    setError(null);
    setOkMsg(null);
  };

  const loadDomain = useCallback(async () => {
    try {
      const [c, a, f, i, g, ct, ln, doa, pr] = await Promise.all([
        fetch("/api/portal/casarotaria/clubes", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/associados", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/familiares", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/infobanc", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/agenda", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/contas", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/lancamentos", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/doacoes", { cache: "no-store" }),
        fetch("/api/portal/casarotaria/produtos", { cache: "no-store" }),
      ]);

      const cj = (await c.json()) as {
        ok?: boolean;
        clubes?: ClubeRow[];
        error?: string;
      };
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
      const prj = (await pr.json()) as {
        ok?: boolean;
        produtos?: EntradaProdutoRow[];
        error?: string;
      };

      if (!c.ok || !cj.ok)
        throw new Error(cj.error || "Falha ao carregar clubes.");
      if (!a.ok || !aj.ok)
        throw new Error(aj.error || "Falha ao carregar associados.");
      if (!f.ok || !fj.ok)
        throw new Error(fj.error || "Falha ao carregar familiares.");
      if (!i.ok || !ij.ok)
        throw new Error(ij.error || "Falha ao carregar dados bancários.");
      if (!g.ok || !gj.ok)
        throw new Error(gj.error || "Falha ao carregar agenda.");
      if (!ct.ok || !ctj.ok)
        throw new Error(ctj.error || "Falha ao carregar contas.");
      if (!ln.ok || !lnj.ok)
        throw new Error(lnj.error || "Falha ao carregar lançamentos.");
      if (!doa.ok || !doj.ok)
        throw new Error(doj.error || "Falha ao carregar doações.");
      if (!pr.ok || !prj.ok)
        throw new Error(prj.error || "Falha ao carregar produtos.");

      setClubes(cj.clubes ?? []);
      setAssociados(aj.associados ?? []);
      setFamiliares(fj.familiares ?? []);
      setInfobanc(ij.registros ?? []);
      setAgenda(gj.agenda ?? []);
      setContas(ctj.contas ?? []);
      setLancamentos(lnj.lancamentos ?? []);
      setLiquido(lnj.liquido ?? "0");
      setDoacoes(doj.doacoes ?? []);
      setProdutos(prj.produtos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    void loadDomain();
  }, [loadDomain]);

  const agendamentosAtivos = agenda.filter(
    (r) => r.status !== "cancelado",
  ).length;

  const sectionProps = {
    saving,
    setSaving,
    setError,
    setOkMsg,
    onReload: loadDomain,
  };

  return (
    <div className="cr-app">
      <header className="cr-topbar">
        <div className="cr-topbar-brand">
          <img
            src="/casarotaria/rotary-icon.jpg"
            alt="Rotary International"
            width={48}
            height={48}
            className="cr-topbar-icon"
          />
          <div>
            <p className="cr-topbar-title">Casa Rotária</p>
            <p className="cr-topbar-sub">Gestão compartilhada</p>
          </div>
        </div>
        <CasarotariaLogoutButton />
      </header>

      <div className="cr-body">
        <CasarotariaKpis
          items={[
            {
              label: "Entradas de produtos",
              value: String(produtos.length),
              icon: <IconBoxCheck />,
            },
            {
              label: "Agendamentos",
              value: String(agendamentosAtivos),
              icon: <IconCalendar />,
            },
            {
              label: "Doações registradas",
              value: String(doacoes.length),
              icon: <IconHeartHand />,
            },
            {
              label: "Movimentação líquida",
              value: fmtMoney(liquido),
              icon: <IconWallet />,
            },
          ]}
        />

        <CasarotariaNav
          tab={tab}
          onTab={(t) => {
            setTab(t);
            clearMsgs();
          }}
        />

        {error ? (
          <p className="cr-alert cr-alert-error" role="alert">
            {error}
          </p>
        ) : null}
        {okMsg ? <p className="cr-alert cr-alert-ok">{okMsg}</p> : null}

        {tab === "pessoas" ? <CasarotariaPessoas {...sectionProps} /> : null}
        {tab === "empresas" ? <CasarotariaEmpresas {...sectionProps} /> : null}
        {tab === "associados" ? (
          <CasarotariaAssociados
            {...sectionProps}
            associados={associados}
            clubes={clubes}
            familiares={familiares}
          />
        ) : null}
        {tab === "familiares" ? (
          <CasarotariaFamiliares
            {...sectionProps}
            associados={associados}
            familiares={familiares}
          />
        ) : null}
        {tab === "clubes" ? (
          <CasarotariaClubes {...sectionProps} clubes={clubes} />
        ) : null}
        {tab === "produtos" ? <CasarotariaProdutos {...sectionProps} /> : null}
        {tab === "financeiro" ? (
          <CasarotariaFinanceiro
            {...sectionProps}
            contas={contas}
            lancamentos={lancamentos}
          />
        ) : null}
        {tab === "doacoes" ? (
          <CasarotariaDoacoes {...sectionProps} doacoes={doacoes} />
        ) : null}
        {tab === "infobanc" ? (
          <CasarotariaInfobanc {...sectionProps} registros={infobanc} />
        ) : null}
        {tab === "agenda" ? (
          <CasarotariaAgenda
            {...sectionProps}
            clubes={clubes}
            agenda={agenda}
          />
        ) : null}
      </div>
    </div>
  );
}

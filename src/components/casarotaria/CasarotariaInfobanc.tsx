"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import type { InfobancRow } from "@/lib/casarotaria-infobanc";
import type { LinkedEmpresa } from "@/lib/empresa";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaInfobancProps = {
  registros: InfobancRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function CasarotariaInfobanc({
  registros,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaInfobancProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [tipocad, setTipocad] = useState<"F" | "J" | null>(null);
  const [nomeQ, setNomeQ] = useState("");
  const [cdpesId, setCdpesId] = useState<number | null>(null);
  const [cdempId, setCdempId] = useState<number | null>(null);
  const [matches, setMatches] = useState<(PessoaLookupMatch | LinkedEmpresa)[]>(
    [],
  );
  const [comboOpen, setComboOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [banco, setBanco] = useState("");
  const [agencia, setAgencia] = useState("");
  const [ccor, setCcor] = useState("");
  const [chpix, setChpix] = useState("");

  const options: SoftSeekOption[] = useMemo(
    () =>
      matches.map((m) => {
        if ("cdpes_id" in m) {
          return {
            id: m.cdpes_id,
            label: m.nome ?? `#${m.cdpes_id}`,
            detail: m.cpf ?? undefined,
          };
        }
        return {
          id: m.cdemp_id,
          label: m.nome_fantasia || m.razao_social,
          detail: m.cnpj,
        };
      }),
    [matches],
  );

  function resetForm() {
    setEditId(null);
    setTipocad(null);
    setNomeQ("");
    setCdpesId(null);
    setCdempId(null);
    setMatches([]);
    setComboOpen(false);
    setBanco("");
    setAgencia("");
    setCcor("");
    setChpix("");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(r: InfobancRow) {
    setEditId(r.id);
    setTipocad(r.tipocad);
    setNomeQ(r.nome ?? "");
    setCdpesId(r.cdpes_id);
    setCdempId(r.cdemp_id);
    setMatches([]);
    setComboOpen(false);
    setBanco(r.banco ?? "");
    setAgencia(r.agencia ?? "");
    setCcor(r.ccor ?? "");
    setChpix(r.chpix ?? "");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  function chooseTipocad(next: "F" | "J") {
    setTipocad(next);
    setNomeQ("");
    setCdpesId(null);
    setCdempId(null);
    setMatches([]);
    setComboOpen(false);
  }

  async function buscarNome() {
    if (!tipocad) return;
    const query = nomeQ.trim();
    if (!query) {
      setError("Informe parte do nome e tecle Enter.");
      return;
    }
    setError(null);
    if (tipocad === "F") {
      // Shared softseek on public.cdpes (any owner_schema) — no Pessoas vínculo required.
      const data = await postJson<{ matches: PessoaLookupMatch[] }>(
        "/api/portal/pessoas/lookup",
        { by: "nome", q: query },
      );
      setMatches(data.matches);
      setActive(0);
      setComboOpen(true);
      if (data.matches.length === 1) {
        const m = data.matches[0]!;
        setCdpesId(m.cdpes_id);
        setCdempId(null);
        setNomeQ(m.nome ?? "");
        setComboOpen(false);
      }
      return;
    }
    const data = await postJson<{ matches: LinkedEmpresa[] }>(
      "/api/portal/empresas/lookup",
      { by: "nome_fantasia", q: query },
    );
    setMatches(data.matches);
    setActive(0);
    setComboOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setCdempId(m.cdemp_id);
      setCdpesId(null);
      setNomeQ(m.nome_fantasia || m.razao_social);
      setComboOpen(false);
    }
  }

  function selectMatch(opt: SoftSeekOption) {
    if (tipocad === "F") {
      const m = (matches as PessoaLookupMatch[]).find(
        (x) => x.cdpes_id === opt.id,
      );
      if (!m) return;
      setCdpesId(m.cdpes_id);
      setCdempId(null);
      setNomeQ(m.nome ?? "");
    } else {
      const m = (matches as LinkedEmpresa[]).find((x) => x.cdemp_id === opt.id);
      if (!m) return;
      setCdempId(m.cdemp_id);
      setCdpesId(null);
      setNomeQ(m.nome_fantasia || m.razao_social);
    }
    setComboOpen(false);
  }

  function onNomeKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!tipocad) return;
    if (e.key === "Enter" && !comboOpen) {
      e.preventDefault();
      void buscarNome().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: comboOpen,
      options,
      activeIndex: active,
      onActiveIndexChange: setActive,
      onSelect: selectMatch,
      onClose: () => setComboOpen(false),
    });
  }

  async function excluir(r: InfobancRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/infobanc", {
        action: "excluir",
        id: r.id,
      });
      setOkMsg("Dados bancários excluídos (soft-delete).");
      await onReload();
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir.");
    } finally {
      setSaving(false);
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!tipocad) {
      setError("Escolha Física ou Jurídica.");
      return;
    }
    if (tipocad === "F" && cdpesId == null) {
      setError("Selecione a pessoa pelo softseek.");
      return;
    }
    if (tipocad === "J" && cdempId == null) {
      setError("Selecione a empresa pelo softseek.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ registro: InfobancRow }>(
        "/api/portal/casarotaria/infobanc",
        {
          id: editId,
          tipocad,
          cdpes_id: tipocad === "F" ? cdpesId : null,
          cdemp_id: tipocad === "J" ? cdempId : null,
          banco,
          agencia,
          ccor,
          chpix,
        },
      );
      setOkMsg("Dados bancários gravados.");
      await onReload();
      setMode("list");
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CasarotariaCrudShell
      title="Dados bancários"
      count={registros.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={[
            "Nome",
            "Tipo",
            "CPF/CNPJ",
            "Banco",
            "Agência",
            "Conta corrente",
            "Chave PIX",
          ]}
          isEmpty={registros.length === 0}
          empty="Nenhum dado bancário."
        >
          {registros.map((r) => (
            <tr key={r.id}>
              <td>{r.nome ?? "—"}</td>
              <td>{r.tipocad === "F" ? "Física" : "Jurídica"}</td>
              <td>{r.documento ?? "—"}</td>
              <td style={{ whiteSpace: "pre-line" }}>{r.banco || "—"}</td>
              <td style={{ whiteSpace: "pre-line" }}>{r.agencia || "—"}</td>
              <td style={{ whiteSpace: "pre-line" }}>{r.ccor || "—"}</td>
              <td style={{ whiteSpace: "pre-line" }}>{r.chpix || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(r)}
                onDelete={() => void excluir(r)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <div className="cr-field">
              <span>O cadastro é de pessoa física ou jurídica?</span>
              <div className="cr-pill-toggle" role="group">
                <button
                  type="button"
                  className={`cr-pill${tipocad === "F" ? " is-active" : ""}`}
                  disabled={saving}
                  onClick={() => chooseTipocad("F")}
                >
                  Física (CPF)
                </button>
                <button
                  type="button"
                  className={`cr-pill${tipocad === "J" ? " is-active" : ""}`}
                  disabled={saving}
                  onClick={() => chooseTipocad("J")}
                >
                  Jurídica (CNPJ)
                </button>
              </div>
            </div>
            <div className="cr-field">
              <span>Nome</span>
              <input
                className="cr-input"
                value={nomeQ}
                onChange={(e) => {
                  setNomeQ(e.target.value);
                  setCdpesId(null);
                  setCdempId(null);
                }}
                onKeyDown={onNomeKeyDown}
                disabled={saving || tipocad == null}
                placeholder={
                  tipocad == null
                    ? "Escolha Física ou Jurídica primeiro"
                    : "Digite parte do nome e tecle Enter para escolher"
                }
                required={
                  tipocad != null &&
                  ((tipocad === "F" && cdpesId == null) ||
                    (tipocad === "J" && cdempId == null))
                }
              />
              <SoftSeekCombo
                options={options}
                open={comboOpen}
                activeIndex={active}
                onActiveIndexChange={setActive}
                onSelect={selectMatch}
                onClose={() => setComboOpen(false)}
              />
            </div>
            <label className="cr-field">
              <span>Banco (código)</span>
              <textarea
                className="cr-textarea"
                value={banco}
                onChange={(e) => setBanco(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Agência</span>
              <textarea
                className="cr-textarea"
                value={agencia}
                onChange={(e) => setAgencia(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Conta corrente</span>
              <textarea
                className="cr-textarea"
                value={ccor}
                onChange={(e) => setCcor(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Chave PIX</span>
              <textarea
                className="cr-textarea"
                value={chpix}
                onChange={(e) => setChpix(e.target.value)}
                rows={3}
                placeholder="Uma chave por linha (alinhada à conta)"
                disabled={saving}
              />
            </label>
          </div>
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

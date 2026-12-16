"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AgendaRow } from "@/lib/casarotaria-agenda";
import type { ClubeRow } from "@/lib/casarotaria-clube";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { fmtDateTime, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaAgendaProps = {
  clubes: ClubeRow[];
  agenda: AgendaRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CasarotariaAgenda({
  clubes,
  agenda,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaAgendaProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [titulo, setTitulo] = useState("");
  const [clubeId, setClubeId] = useState<number | "">("");
  const [respId, setRespId] = useState<number | null>(null);
  const [respQ, setRespQ] = useState("");
  const [respMatches, setRespMatches] = useState<PessoaLookupMatch[]>([]);
  const [respOpen, setRespOpen] = useState(false);
  const [respActive, setRespActive] = useState(0);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [finalidade, setFinalidade] = useState("");
  const [status, setStatus] = useState<"agendado" | "cancelado">("agendado");

  const respOptions: SoftSeekOption[] = useMemo(
    () =>
      respMatches.map((m) => ({
        id: m.cdpes_id,
        label: m.nome ?? `#${m.cdpes_id}`,
        detail: m.cpf ?? undefined,
      })),
    [respMatches],
  );

  function resetForm() {
    setEditId(null);
    setTitulo("");
    setClubeId("");
    setRespId(null);
    setRespQ("");
    setRespMatches([]);
    setRespOpen(false);
    setInicio("");
    setFim("");
    setFinalidade("");
    setStatus("agendado");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(a: AgendaRow) {
    setEditId(a.id);
    setTitulo(a.titulo);
    setClubeId(a.clube_id);
    setRespId(a.responsavel_cdpes_id);
    setRespQ(a.responsavel_nome ?? "");
    setRespMatches([]);
    setRespOpen(false);
    setInicio(toDatetimeLocal(a.inicio));
    setFim(toDatetimeLocal(a.fim));
    setFinalidade(a.finalidade ?? "");
    setStatus(a.status);
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function buscarResp() {
    const query = respQ.trim();
    if (!query) return;
    const byDoc = query.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
    const data = await postJson<{ matches: PessoaLookupMatch[] }>(
      "/api/portal/pessoas/lookup",
      {
        by: byDoc,
        q: byDoc === "cpf" ? query.replace(/\D/g, "") : query,
        linkedOnly: true,
      },
    );
    setRespMatches(data.matches);
    setRespActive(0);
    setRespOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setRespId(m.cdpes_id);
      setRespQ(m.nome ?? "");
      setRespOpen(false);
    }
  }

  function onRespKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !respOpen) {
      e.preventDefault();
      void buscarResp().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: respOpen,
      options: respOptions,
      activeIndex: respActive,
      onActiveIndexChange: setRespActive,
      onSelect: (opt) => {
        setRespId(Number(opt.id));
        setRespQ(opt.label);
        setRespOpen(false);
      },
      onClose: () => setRespOpen(false),
    });
  }

  async function excluir(a: AgendaRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/agenda", {
        action: "excluir",
        id: a.id,
      });
      setOkMsg("Agendamento excluído (soft-delete).");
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
    if (clubeId === "") {
      setError("Clube obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ item: AgendaRow }>("/api/portal/casarotaria/agenda", {
        id: editId,
        titulo,
        clube_id: clubeId,
        responsavel_cdpes_id: respId,
        inicio: inicio ? new Date(inicio).toISOString() : "",
        fim: fim ? new Date(fim).toISOString() : "",
        finalidade,
        status,
      });
      setOkMsg("Agendamento gravado.");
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
      title="Agenda de ocupação"
      count={agenda.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Início", "Término", "Evento", "Clube", "Finalidade"]}
          isEmpty={agenda.length === 0}
          empty="Nenhum agendamento."
        >
          {agenda.map((a) => (
            <tr key={a.id}>
              <td>{fmtDateTime(a.inicio)}</td>
              <td>{fmtDateTime(a.fim)}</td>
              <td>{a.titulo}</td>
              <td>{a.clube_nome ?? "—"}</td>
              <td>{a.finalidade || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(a)}
                onDelete={() => void excluir(a)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <label className="cr-field">
              <span>Evento / reunião</span>
              <input
                className="cr-input"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Clube</span>
              <select
                className="cr-select"
                value={clubeId === "" ? "" : String(clubeId)}
                onChange={(e) =>
                  setClubeId(e.target.value ? Number(e.target.value) : "")
                }
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {clubes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                    {c.sigla ? ` (${c.sigla})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="cr-field">
              <span>Responsável</span>
              <input
                className="cr-input"
                value={respQ}
                onChange={(e) => {
                  setRespQ(e.target.value);
                  setRespId(null);
                }}
                onKeyDown={onRespKeyDown}
                placeholder="Digite parte do nome e tecle Enter para escolher"
                disabled={saving}
              />
              <SoftSeekCombo
                options={respOptions}
                open={respOpen}
                activeIndex={respActive}
                onActiveIndexChange={setRespActive}
                onSelect={(opt) => {
                  setRespId(Number(opt.id));
                  setRespQ(opt.label);
                  setRespOpen(false);
                }}
                onClose={() => setRespOpen(false)}
              />
            </div>
            <label className="cr-field">
              <span>Início</span>
              <input
                className="cr-input"
                type="datetime-local"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Término</span>
              <input
                className="cr-input"
                type="datetime-local"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Finalidade</span>
              <textarea
                className="cr-textarea"
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value)}
                rows={3}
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

"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { CARGOS, type Cargo } from "@/lib/casarotaria-api";
import type { AssociadoRow } from "@/lib/casarotaria-associado";
import type { ClubeRow } from "@/lib/casarotaria-clube";
import type { FamiliarRow } from "@/lib/casarotaria-familiar";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { PortalDateInput } from "@/components/PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "@/components/SoftSeekCombo";
import { ageYears, fmtDate, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaAssociadosProps = {
  associados: AssociadoRow[];
  clubes: ClubeRow[];
  familiares: FamiliarRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function dependentesLabel(
  associadoId: number,
  familiares: FamiliarRow[],
): string {
  const rows = familiares
    .filter((f) => f.associado_id === associadoId)
    .slice()
    .sort((a, b) => {
      const da = a.dtnasc ? String(a.dtnasc) : "";
      const db = b.dtnasc ? String(b.dtnasc) : "";
      return db.localeCompare(da);
    });
  if (rows.length === 0) return "—";
  return rows
    .map((f) => {
      const ordem = String(f.ordem).padStart(2, "0");
      const age = ageYears(f.dtnasc);
      const agePart = age != null ? ` (${age} Anos)` : "";
      return `${ordem} · ${f.tipo} · ${f.nome}${agePart}`;
    })
    .join("\n");
}

export function CasarotariaAssociados({
  associados,
  clubes,
  familiares,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaAssociadosProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [cdpesId, setCdpesId] = useState<number | null>(null);
  const [pessoaQ, setPessoaQ] = useState("");
  const [pessoaMatches, setPessoaMatches] = useState<PessoaLookupMatch[]>([]);
  const [pessoaOpen, setPessoaOpen] = useState(false);
  const [pessoaActive, setPessoaActive] = useState(0);
  const [clubeId, setClubeId] = useState<number | "">("");
  const [cargo, setCargo] = useState<Cargo>("Sem Cargo");
  const [dtposse, setDtposse] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [observacoes, setObservacoes] = useState("");

  const pessoaOptions: SoftSeekOption[] = useMemo(
    () =>
      pessoaMatches.map((m) => ({
        id: m.cdpes_id,
        label: m.nome ?? `(#${m.cdpes_id})`,
        detail: m.cpf ?? undefined,
      })),
    [pessoaMatches],
  );

  function resetForm() {
    setEditId(null);
    setCdpesId(null);
    setPessoaQ("");
    setPessoaMatches([]);
    setPessoaOpen(false);
    setClubeId("");
    setCargo("Sem Cargo");
    setDtposse("");
    setAtivo(true);
    setObservacoes("");
  }

  function openNovo() {
    resetForm();
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(a: AssociadoRow) {
    setEditId(a.id);
    setCdpesId(a.cdpes_id);
    setPessoaQ(a.pessoa_nome ?? "");
    setPessoaMatches([]);
    setPessoaOpen(false);
    setClubeId(a.clube_id);
    setCargo(a.cargo);
    setDtposse(a.dtposse ? String(a.dtposse).slice(0, 10) : "");
    setAtivo(a.ativo === "t");
    setObservacoes(a.observacoes ?? "");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function buscarPessoa() {
    const q = pessoaQ.trim();
    if (!q) {
      setError("Informe parte do nome da pessoa e tecle Enter.");
      return;
    }
    setError(null);
    const by =
      /^\d{11}$/.test(q.replace(/\D/g, "")) &&
      q.replace(/\D/g, "").length === 11
        ? "cpf"
        : "nome";
    const data = await postJson<{ matches: PessoaLookupMatch[] }>(
      "/api/portal/pessoas/lookup",
      {
        by,
        q: by === "cpf" ? q.replace(/\D/g, "") : q,
        linkedOnly: true,
      },
    );
    setPessoaMatches(data.matches);
    setPessoaActive(0);
    setPessoaOpen(true);
    if (data.matches.length === 1) {
      const m = data.matches[0]!;
      setCdpesId(m.cdpes_id);
      setPessoaQ(m.nome ?? "");
      setPessoaOpen(false);
    }
  }

  function onPessoaKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !pessoaOpen) {
      e.preventDefault();
      void buscarPessoa().catch((err) =>
        setError(err instanceof Error ? err.message : "Falha na busca."),
      );
      return;
    }
    softSeekKeyDown(e, {
      open: pessoaOpen,
      options: pessoaOptions,
      activeIndex: pessoaActive,
      onActiveIndexChange: setPessoaActive,
      onSelect: (opt) => {
        const m = pessoaMatches.find((x) => x.cdpes_id === opt.id);
        if (!m) return;
        setCdpesId(m.cdpes_id);
        setPessoaQ(m.nome ?? "");
        setPessoaOpen(false);
      },
      onClose: () => setPessoaOpen(false),
    });
  }

  async function excluir(a: AssociadoRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/associados", {
        action: "excluir",
        id: a.id,
      });
      setOkMsg("Associado excluído (soft-delete).");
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
    if (cdpesId == null || clubeId === "") {
      setError("Pessoa e clube são obrigatórios.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ associado: AssociadoRow }>(
        "/api/portal/casarotaria/associados",
        {
          id: editId,
          cdpes_id: cdpesId,
          clube_id: clubeId,
          cargo,
          dtposse: cargo === "Sem Cargo" ? null : dtposse || null,
          ativo: ativo ? "t" : "f",
          observacoes,
        },
      );
      setOkMsg("Associado gravado.");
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
      title="Associados"
      count={associados.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={[
            "Associado",
            "Cargo",
            "Clube",
            "Posse",
            "Situação",
            "Dependentes",
          ]}
          isEmpty={associados.length === 0}
          empty="Nenhum associado."
        >
          {associados.map((a) => (
            <tr key={a.id}>
              <td>{a.pessoa_nome ?? "—"}</td>
              <td>{a.cargo}</td>
              <td>{a.clube_nome ?? "—"}</td>
              <td>{fmtDate(a.dtposse)}</td>
              <td>{a.ativo === "t" ? "Ativo" : "Inativo"}</td>
              <td style={{ whiteSpace: "pre-line" }}>
                {dependentesLabel(a.id, familiares)}
              </td>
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
            <div className="cr-field">
              <span>Associado (pessoa)</span>
              <input
                className="cr-input"
                value={pessoaQ}
                onChange={(e) => {
                  setPessoaQ(e.target.value);
                  setCdpesId(null);
                }}
                onKeyDown={onPessoaKeyDown}
                placeholder="Digite parte do nome e tecle Enter para escolher"
                disabled={saving}
                required={cdpesId == null}
              />
              <SoftSeekCombo
                options={pessoaOptions}
                open={pessoaOpen}
                activeIndex={pessoaActive}
                onActiveIndexChange={setPessoaActive}
                onSelect={(opt) => {
                  const m = pessoaMatches.find((x) => x.cdpes_id === opt.id);
                  if (!m) return;
                  setCdpesId(m.cdpes_id);
                  setPessoaQ(m.nome ?? "");
                  setPessoaOpen(false);
                }}
                onClose={() => setPessoaOpen(false)}
              />
            </div>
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
            <label className="cr-field">
              <span>Cargo</span>
              <select
                className="cr-select"
                value={cargo}
                onChange={(e) => setCargo(e.target.value as Cargo)}
                disabled={saving}
              >
                {CARGOS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {cargo !== "Sem Cargo" ? (
              <label className="cr-field">
                <span>Posse</span>
                <PortalDateInput
                  value={dtposse}
                  onChange={setDtposse}
                  disabled={saving}
                />
              </label>
            ) : null}
            <label className="cr-field">
              <span>
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  disabled={saving}
                />{" "}
                Associado ativo
              </span>
            </label>
            <label className="cr-field">
              <span>Observações</span>
              <textarea
                className="cr-textarea"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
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

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { FAMILIAR_TIPOS, type FamiliarTipo } from "@/lib/casarotaria-api";
import type { AssociadoRow } from "@/lib/casarotaria-associado";
import type { FamiliarRow } from "@/lib/casarotaria-familiar";
import { PortalDateInput } from "@/components/PortalDateInput";
import { fmtDate, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaFamiliaresProps = {
  associados: AssociadoRow[];
  familiares: FamiliarRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

function suggestOrdem(
  familiares: FamiliarRow[],
  associadoId: number,
  tipo: FamiliarTipo,
): string {
  const max = familiares
    .filter((f) => f.associado_id === associadoId && f.tipo === tipo)
    .reduce((acc, f) => Math.max(acc, Number(f.ordem) || 0), 0);
  return String(max + 1).padStart(2, "0");
}

export function CasarotariaFamiliares({
  associados,
  familiares,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaFamiliaresProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [filterAssociado, setFilterAssociado] = useState<number | "">("");
  const [editId, setEditId] = useState<number | null>(null);
  const [associadoId, setAssociadoId] = useState<number | "">("");
  const [tipo, setTipo] = useState<FamiliarTipo>("Filho");
  const [ordem, setOrdem] = useState("01");
  const [nome, setNome] = useState("");
  const [sexo, setSexo] = useState("");
  const [dtnasc, setDtnasc] = useState("");

  const filtered = useMemo(() => {
    if (filterAssociado === "") return familiares;
    return familiares.filter((f) => f.associado_id === filterAssociado);
  }, [familiares, filterAssociado]);

  useEffect(() => {
    if (mode !== "form" || editId != null) return;
    if (associadoId === "") return;
    setOrdem(suggestOrdem(familiares, associadoId, tipo));
  }, [associadoId, tipo, familiares, mode, editId]);

  function resetForm() {
    setEditId(null);
    setAssociadoId("");
    setTipo("Filho");
    setOrdem("01");
    setNome("");
    setSexo("");
    setDtnasc("");
  }

  function openNovo() {
    resetForm();
    if (filterAssociado !== "") setAssociadoId(filterAssociado);
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(f: FamiliarRow) {
    setEditId(f.id);
    setAssociadoId(f.associado_id);
    setTipo(f.tipo);
    setOrdem(String(f.ordem).padStart(2, "0"));
    setNome(f.nome);
    setSexo(f.sexo ?? "");
    setDtnasc(f.dtnasc ? String(f.dtnasc).slice(0, 10) : "");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    resetForm();
    setMode("list");
  }

  async function excluir(f: FamiliarRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/familiares", {
        action: "excluir",
        id: f.id,
      });
      setOkMsg("Familiar excluído (soft-delete).");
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
    if (associadoId === "") {
      setError("Associado obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson<{ familiar: FamiliarRow }>(
        "/api/portal/casarotaria/familiares",
        {
          id: editId,
          associado_id: associadoId,
          tipo,
          ordem,
          nome,
          sexo: sexo || null,
          dtnasc: dtnasc || null,
        },
      );
      setOkMsg("Familiar gravado.");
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
      title="Familiares"
      count={filtered.length}
      mode={mode}
      onNovo={openNovo}
      toolbar={
        mode === "list" ? (
          <label className="cr-field">
            <span>Associado</span>
            <select
              className="cr-select"
              value={filterAssociado === "" ? "" : String(filterAssociado)}
              onChange={(e) =>
                setFilterAssociado(e.target.value ? Number(e.target.value) : "")
              }
            >
              <option value="">Todos os associados</option>
              {associados.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.pessoa_nome} · {a.clube_sigla || a.clube_nome}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={[
            "Associado",
            "Parentesco",
            "Ordem",
            "Dependente",
            "Sexo",
            "Nascimento",
          ]}
          isEmpty={filtered.length === 0}
          empty="Nenhum familiar."
        >
          {filtered.map((f) => (
            <tr key={f.id}>
              <td>{f.socio_nome ?? "—"}</td>
              <td>{f.tipo}</td>
              <td>{String(f.ordem).padStart(2, "0")}</td>
              <td>{f.nome}</td>
              <td>{f.sexo ?? "—"}</td>
              <td>{fmtDate(f.dtnasc)}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(f)}
                onDelete={() => void excluir(f)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <label className="cr-field">
              <span>Associado</span>
              <select
                className="cr-select"
                value={associadoId === "" ? "" : String(associadoId)}
                onChange={(e) =>
                  setAssociadoId(e.target.value ? Number(e.target.value) : "")
                }
                required
                disabled={saving}
              >
                <option value="">Selecione</option>
                {associados.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.pessoa_nome} · {a.clube_sigla || a.clube_nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span>Tipo</span>
              <select
                className="cr-select"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as FamiliarTipo)}
                disabled={saving}
              >
                {FAMILIAR_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span>Ordem</span>
              <input
                className="cr-input"
                value={ordem}
                onChange={(e) => setOrdem(e.target.value)}
                inputMode="numeric"
                required
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Nome</span>
              <input
                className="cr-input"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                maxLength={150}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Sexo</span>
              <select
                className="cr-select"
                value={sexo}
                onChange={(e) => setSexo(e.target.value)}
                disabled={saving}
              >
                <option value="">—</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </label>
            <label className="cr-field">
              <span>Nascimento</span>
              <PortalDateInput
                value={dtnasc}
                onChange={setDtnasc}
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

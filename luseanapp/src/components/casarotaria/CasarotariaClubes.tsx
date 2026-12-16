"use client";

import { useState, type FormEvent } from "react";
import type { ClubeRow } from "@/lib/casarotaria-clube";
import { postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaClubesProps = {
  clubes: ClubeRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function CasarotariaClubes({
  clubes,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaClubesProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [editId, setEditId] = useState<number | null>(null);
  const [nome, setNome] = useState("");
  const [sigla, setSigla] = useState("");
  const [ativo, setAtivo] = useState(true);

  function openNovo() {
    setEditId(null);
    setNome("");
    setSigla("");
    setAtivo(true);
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(c: ClubeRow) {
    setEditId(c.id);
    setNome(c.nome);
    setSigla(c.sigla ?? "");
    setAtivo(c.ativo === "t");
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    setMode("list");
    setEditId(null);
    setNome("");
    setSigla("");
    setAtivo(true);
  }

  async function excluir(c: ClubeRow) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/casarotaria/clubes", {
        action: "excluir",
        id: c.id,
      });
      setOkMsg("Clube excluído (soft-delete).");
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
    setSaving(true);
    setError(null);
    try {
      await postJson<{ clube: ClubeRow }>("/api/portal/casarotaria/clubes", {
        id: editId,
        nome,
        sigla,
        ativo: ativo ? "t" : "f",
      });
      setOkMsg("Clube gravado.");
      await onReload();
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CasarotariaCrudShell
      title="Clubes"
      count={clubes.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Clube", "Sigla"]}
          isEmpty={clubes.length === 0}
          empty="Nenhum clube cadastrado."
        >
          {clubes.map((c) => (
            <tr key={c.id}>
              <td>{c.nome}</td>
              <td>{c.sigla || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(c)}
                onDelete={() => void excluir(c)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <div className="cr-form-grid">
            <label className="cr-field">
              <span>Nome</span>
              <input
                className="cr-input"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                maxLength={120}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>Sigla</span>
              <input
                className="cr-input"
                value={sigla}
                onChange={(e) => setSigla(e.target.value)}
                maxLength={16}
                disabled={saving}
              />
            </label>
            <label className="cr-field">
              <span>
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  disabled={saving}
                />{" "}
                Clube ativo
              </span>
            </label>
          </div>
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

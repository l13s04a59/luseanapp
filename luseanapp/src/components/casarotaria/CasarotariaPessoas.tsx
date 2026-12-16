"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LinkedPessoa } from "@/lib/pessoa";
import {
  emptyPessoaForm,
  pessoaFormFromRecord,
  pessoaFormToInput,
  usePessoaLookups,
  PortalPessoaFields,
  type PessoaFormState,
} from "@/components/PortalPessoaFields";
import { fmtDate, postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaPessoasProps = {
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function CasarotariaPessoas({
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaPessoasProps) {
  const { escolarOptions, estcivOptions } = usePessoaLookups();
  const [mode, setMode] = useState<"list" | "form">("list");
  const [pessoas, setPessoas] = useState<LinkedPessoa[]>([]);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<PessoaFormState>(emptyPessoaForm);

  const load = useCallback(async () => {
    const res = await fetch("/api/portal/pessoas", { cache: "no-store" });
    const data = (await res.json()) as {
      ok?: boolean;
      pessoas?: LinkedPessoa[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Falha ao carregar pessoas.");
    }
    setPessoas(data.pessoas ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) =>
      setError(err instanceof Error ? err.message : "Falha ao carregar."),
    );
  }, [load, setError]);

  function openNovo() {
    setEditId(null);
    setForm(emptyPessoaForm());
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(p: LinkedPessoa) {
    setEditId(p.cdpes_id);
    setForm(pessoaFormFromRecord(p));
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    setMode("list");
    setEditId(null);
    setForm(emptyPessoaForm());
  }

  async function excluir(p: LinkedPessoa) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/pessoas", {
        excluir: true,
        cdpes_id: p.cdpes_id,
      });
      setOkMsg("Vínculo removido (soft-delete).");
      await load();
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
      const data = await postJson<{ pessoa?: LinkedPessoa; cdpesId?: number }>(
        "/api/portal/pessoas",
        {
          ...(editId != null ? { cdpes_id: editId } : {}),
          ...pessoaFormToInput(form),
        },
      );
      if (data.pessoa) {
        setEditId(data.pessoa.cdpes_id);
        setForm(pessoaFormFromRecord(data.pessoa));
      } else if (data.cdpesId) {
        setEditId(data.cdpesId);
      }
      setOkMsg("Pessoa gravada.");
      await load();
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
      title="Pessoas (cdpes)"
      count={pessoas.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={["Nome", "CPF", "Nascimento", "Cidade", "Celular"]}
          isEmpty={pessoas.length === 0}
          empty="Nenhuma pessoa vinculada."
        >
          {pessoas.map((p) => (
            <tr key={p.cdpes_id}>
              <td>{p.nome ?? "—"}</td>
              <td>{p.cpf ?? "—"}</td>
              <td>{fmtDate(p.dtnasc)}</td>
              <td>{p.endcid ?? "—"}</td>
              <td>{p.celular ?? "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(p)}
                onDelete={() => void excluir(p)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <PortalPessoaFields
            value={form}
            onChange={setForm}
            escolarOptions={escolarOptions}
            estcivOptions={estcivOptions}
            disabled={saving}
            sexoOptions={["M", "F"]}
          />
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

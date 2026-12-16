"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { LinkedEmpresa } from "@/lib/empresa";
import {
  emptyEmpresaForm,
  empresaFormFromRecord,
  empresaFormToInput,
  PortalEmpresaFields,
  type EmpresaFormState,
} from "@/components/PortalEmpresaFields";
import { postJson } from "./format";
import {
  CasarotariaCrudShell,
  CasarotariaFormActions,
  CasarotariaRowActions,
  CasarotariaTable,
} from "./CasarotariaUi";

export type CasarotariaEmpresasProps = {
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function CasarotariaEmpresas({
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: CasarotariaEmpresasProps) {
  const [mode, setMode] = useState<"list" | "form">("list");
  const [empresas, setEmpresas] = useState<LinkedEmpresa[]>([]);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<EmpresaFormState>(emptyEmpresaForm);

  const load = useCallback(async () => {
    const res = await fetch("/api/portal/empresas", { cache: "no-store" });
    const data = (await res.json()) as {
      ok?: boolean;
      empresas?: LinkedEmpresa[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Falha ao carregar empresas.");
    }
    setEmpresas(data.empresas ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) =>
      setError(err instanceof Error ? err.message : "Falha ao carregar."),
    );
  }, [load, setError]);

  function openNovo() {
    setEditId(null);
    setForm(emptyEmpresaForm());
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function openEdit(e: LinkedEmpresa) {
    setEditId(e.cdemp_id);
    setForm(empresaFormFromRecord(e));
    setMode("form");
    setError(null);
    setOkMsg(null);
  }

  function cancel() {
    setMode("list");
    setEditId(null);
    setForm(emptyEmpresaForm());
  }

  async function excluir(row: LinkedEmpresa) {
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/portal/empresas", {
        excluir: true,
        cdemp_id: row.cdemp_id,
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
      const data = await postJson<{
        empresa?: LinkedEmpresa;
        cdempId?: number;
      }>("/api/portal/empresas", {
        ...(editId != null ? { cdemp_id: editId } : {}),
        ...empresaFormToInput(form),
      });
      if (data.empresa) {
        setEditId(data.empresa.cdemp_id);
        setForm(empresaFormFromRecord(data.empresa));
      } else if (data.cdempId) {
        setEditId(data.cdempId);
      }
      setOkMsg("Empresa gravada.");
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
      title="Empresas (cdemp)"
      count={empresas.length}
      mode={mode}
      onNovo={openNovo}
    >
      {mode === "list" ? (
        <CasarotariaTable
          columns={[
            "Razão social",
            "Nome fantasia",
            "CNPJ",
            "Cidade",
            "Telefone",
          ]}
          isEmpty={empresas.length === 0}
          empty="Nenhuma empresa vinculada."
        >
          {empresas.map((row) => (
            <tr key={row.cdemp_id}>
              <td>{row.razao_social || "—"}</td>
              <td>{row.nome_fantasia || "—"}</td>
              <td>{row.cnpj || "—"}</td>
              <td>{row.end_cidade || "—"}</td>
              <td>{row.telefone || "—"}</td>
              <CasarotariaRowActions
                disabled={saving}
                onEdit={() => openEdit(row)}
                onDelete={() => void excluir(row)}
              />
            </tr>
          ))}
        </CasarotariaTable>
      ) : (
        <form className="cr-form" onSubmit={salvar}>
          <PortalEmpresaFields
            value={form}
            onChange={setForm}
            disabled={saving}
          />
          <CasarotariaFormActions saving={saving} onCancel={cancel} />
        </form>
      )}
    </CasarotariaCrudShell>
  );
}

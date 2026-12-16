"use client";

import { useState, type FormEvent } from "react";
import { DOACAO_TIPOS, type DoacaoTipo } from "@/lib/casarotaria-api";
import type { DoacaoRow } from "@/lib/casarotaria-doacao";
import type { PessoaLookupMatch } from "@/lib/pessoa";
import { isoToBrDate } from "@/lib/br-date";
import { PortalDateInput } from "./PortalDateInput";
import {
  SoftSeekCombo,
  softSeekKeyDown,
  type SoftSeekOption,
} from "./SoftSeekCombo";

type Modo = "idle" | "inclusao" | "alteracao" | "lista";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Falha na requisição.");
  }
  return data;
}

function fmtMoney(v: string | null | undefined): string {
  if (v == null || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type Props = {
  doacoes: DoacaoRow[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  setError: (v: string | null) => void;
  setOkMsg: (v: string | null) => void;
  onReload: () => Promise<void>;
};

export function PortalCasarotariaDoacoes({
  doacoes,
  saving,
  setSaving,
  setError,
  setOkMsg,
  onReload,
}: Props) {
  const [by, setBy] = useState<"descricao" | "id">("descricao");
  const [q, setQ] = useState("");
  const [modo, setModo] = useState<Modo>("idle");
  const [matches, setMatches] = useState<DoacaoRow[]>([]);
  const [active, setActive] = useState(0);
  const [editId, setEditId] = useState<number | null>(null);
  const [data, setData] = useState("");
  const [tipo, setTipo] = useState<DoacaoTipo>("material");
  const [doadorId, setDoadorId] = useState<number | null>(null);
  const [doadorQ, setDoadorQ] = useState("");
  const [doadorMatches, setDoadorMatches] = useState<PessoaLookupMatch[]>([]);
  const [doadorOpen, setDoadorOpen] = useState(false);
  const [doadorActive, setDoadorActive] = useState(0);
  const [descricao, setDescricao] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [unidade, setUnidade] = useState("");
  const [valor, setValor] = useState("");
  const [destino, setDestino] = useState("Obra do prédio");
  const [excluir, setExcluir] = useState(false);

  function limpar() {
    setQ("");
    setModo("idle");
    setMatches([]);
    setEditId(null);
    setData("");
    setTipo("material");
    setDoadorId(null);
    setDoadorQ("");
    setDoadorMatches([]);
    setDoadorOpen(false);
    setDescricao("");
    setQuantidade("");
    setUnidade("");
    setValor("");
    setDestino("Obra do prédio");
    setExcluir(false);
  }

  function fill(d: DoacaoRow) {
    setEditId(d.id);
    setData(d.data ? String(d.data).slice(0, 10) : "");
    setTipo(d.tipo);
    setDoadorId(d.doador_cdpes_id);
    setDoadorQ(d.doador_nome ?? "");
    setDescricao(d.descricao);
    setQuantidade(d.quantidade ? fmtMoney(d.quantidade) : "");
    setUnidade(d.unidade ?? "");
    setValor(d.valor_estimado ? fmtMoney(d.valor_estimado) : "");
    setDestino(d.destino);
    setModo("alteracao");
    setMatches([]);
    setExcluir(false);
    setQ(by === "id" ? String(d.id) : d.descricao);
  }

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const dataRes = await postJson<{ modo: Modo; matches: DoacaoRow[] }>(
        "/api/portal/casarotaria/doacoes/lookup",
        { by, q },
      );
      setMatches(dataRes.matches);
      setActive(0);
      if (dataRes.modo === "alteracao" && dataRes.matches[0]) {
        fill(dataRes.matches[0]);
        setOkMsg("Doação encontrada — modo Alteração.");
      } else if (dataRes.modo === "inclusao") {
        setModo("inclusao");
        setEditId(null);
        setDescricao(by === "descricao" ? q : "");
        setExcluir(false);
        setOkMsg("Não encontrada — modo Inclusão.");
      } else {
        setModo("lista");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na busca.");
    }
  }

  async function buscarDoador() {
    const query = doadorQ.trim();
    if (!query) return;
    const byDoc =
      query.replace(/\D/g, "").length === 11 ? "cpf" : "nome";
    const dataRes = await postJson<{ matches: PessoaLookupMatch[] }>(
      "/api/portal/pessoas/lookup",
      {
        by: byDoc,
        q: byDoc === "cpf" ? query.replace(/\D/g, "") : query,
      },
    );
    setDoadorMatches(dataRes.matches);
    setDoadorActive(0);
    setDoadorOpen(true);
    if (dataRes.matches.length === 1) {
      const m = dataRes.matches[0]!;
      setDoadorId(m.cdpes_id);
      setDoadorQ(m.nome ?? "");
      setDoadorOpen(false);
    }
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (doadorId == null) {
      setError("Doador é obrigatório.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (excluir && editId != null) {
        await postJson("/api/portal/casarotaria/doacoes", {
          action: "excluir",
          id: editId,
        });
        limpar();
        setOkMsg("Doação excluída (soft-delete).");
        await onReload();
        return;
      }
      const dataRes = await postJson<{ doacao: DoacaoRow }>(
        "/api/portal/casarotaria/doacoes",
        {
          id: editId,
          data,
          tipo,
          doador_cdpes_id: doadorId,
          descricao,
          quantidade: quantidade || null,
          unidade: unidade || null,
          valor_estimado: valor || null,
          destino,
        },
      );
      fill(dataRes.doacao);
      setOkMsg("Doação gravada.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao gravar.");
    } finally {
      setSaving(false);
    }
  }

  const options: SoftSeekOption[] = matches.map((m) => ({
    id: m.id,
    label: m.descricao,
    detail: `${isoToBrDate(m.data) || m.data} · ${m.tipo} · ${m.doador_nome ?? ""}`,
  }));

  const doadorOptions: SoftSeekOption[] = doadorMatches.map((m) => ({
    id: m.cdpes_id,
    label: m.nome ?? `#${m.cdpes_id}`,
    detail: m.cpf ?? undefined,
  }));

  return (
    <div>
      <form className="portal-manut-key" onSubmit={buscar}>
        <label className="portal-login-field">
          <span>Buscar por</span>
          <select
            value={by}
            onChange={(e) => setBy(e.target.value as "descricao" | "id")}
          >
            <option value="descricao">Descrição</option>
            <option value="id">Id</option>
          </select>
        </label>
        <label className="portal-login-field">
          <span>Chave</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) =>
              softSeekKeyDown(e, {
                open: modo === "lista",
                options,
                activeIndex: active,
                onActiveIndexChange: setActive,
                onSelect: (opt) => {
                  const row = matches.find((m) => m.id === opt.id);
                  if (row) fill(row);
                },
                onClose: () => setModo(editId ? "alteracao" : "idle"),
              })
            }
          />
        </label>
        <button type="submit" className="portal-btn" disabled={saving}>
          Buscar
        </button>
      </form>

      <SoftSeekCombo
        options={options}
        open={modo === "lista"}
        activeIndex={active}
        onActiveIndexChange={setActive}
        onSelect={(opt) => {
          const row = matches.find((m) => m.id === opt.id);
          if (row) fill(row);
        }}
        onClose={() => setModo(editId ? "alteracao" : "idle")}
      />

      {modo === "inclusao" || modo === "alteracao" ? (
        <form className="portal-manut-body portal-crud-form" onSubmit={gravar}>
          <h3 className="portal-data-subtitle">
            Modo: {modo === "alteracao" ? `Alteração #${editId}` : "Inclusão"}
          </h3>
          <div className="portal-form-grid">
            <label className="portal-login-field">
              <span>Data</span>
              <PortalDateInput
                value={data}
                onChange={setData}
                required
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Tipo</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as DoacaoTipo)}
                disabled={saving}
              >
                {DOACAO_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t === "material" ? "Material" : "Mão de obra"}
                  </option>
                ))}
              </select>
            </label>
            <label className="portal-login-field portal-span-2">
              <span>Doador (pessoa)</span>
              <input
                value={doadorQ}
                onChange={(e) => setDoadorQ(e.target.value)}
                disabled={saving}
                onKeyDown={(e) =>
                  softSeekKeyDown(e, {
                    open: doadorOpen,
                    options: doadorOptions,
                    activeIndex: doadorActive,
                    onActiveIndexChange: setDoadorActive,
                    onSelect: (opt) => {
                      setDoadorId(Number(opt.id));
                      setDoadorQ(opt.label);
                      setDoadorOpen(false);
                    },
                    onClose: () => setDoadorOpen(false),
                  })
                }
              />
            </label>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              disabled={saving}
              onClick={() =>
                void buscarDoador().catch((err) =>
                  setError(String(err.message ?? err)),
                )
              }
            >
              Buscar doador
            </button>
            <SoftSeekCombo
              options={doadorOptions}
              open={doadorOpen}
              activeIndex={doadorActive}
              onActiveIndexChange={setDoadorActive}
              onSelect={(opt) => {
                setDoadorId(Number(opt.id));
                setDoadorQ(opt.label);
                setDoadorOpen(false);
              }}
              onClose={() => setDoadorOpen(false)}
            />
            <label className="portal-login-field portal-span-2">
              <span>Material ou serviço</span>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
                maxLength={300}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Quantidade / horas</span>
              <input
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Unidade</span>
              <input
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                maxLength={40}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Valor estimado</span>
              <input
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="portal-login-field">
              <span>Destino</span>
              <input
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                required
                maxLength={200}
                disabled={saving}
              />
            </label>
            {modo === "alteracao" ? (
              <label className="portal-login-field">
                <span>
                  <input
                    type="checkbox"
                    checked={excluir}
                    onChange={(e) => setExcluir(e.target.checked)}
                    disabled={saving}
                  />{" "}
                  Quer Excluir?
                </span>
              </label>
            ) : null}
          </div>
          <div className="portal-manut-actions">
            <button type="submit" className="portal-btn" disabled={saving}>
              {excluir ? "Excluir" : "Gravar"}
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={limpar}
              disabled={saving}
            >
              Limpar / Nova
            </button>
          </div>
        </form>
      ) : null}

      <h3 className="portal-data-subtitle">Doações</h3>
      {doacoes.length === 0 ? (
        <p className="portal-data-hint">Nenhuma doação.</p>
      ) : (
        <ul className="portal-crud-list" role="list">
          {doacoes.map((d) => (
            <li key={d.id}>
              <div>
                <strong>{d.descricao}</strong>
                <span className="portal-crud-meta">
                  {isoToBrDate(d.data) || d.data} ·{" "}
                  {d.tipo === "material" ? "Material" : "Mão de obra"}{" "}
                  · {d.doador_nome}
                  {d.valor_estimado
                    ? ` · R$ ${fmtMoney(d.valor_estimado)}`
                    : ""}
                </span>
              </div>
              <button
                type="button"
                className="portal-linkish"
                onClick={() => fill(d)}
              >
                Selecionar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

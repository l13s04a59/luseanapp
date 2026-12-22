"use client";

import type { ReactNode } from "react";

export type CasarotariaTab =
  | "pessoas"
  | "empresas"
  | "associados"
  | "familiares"
  | "clubes"
  | "produtos"
  | "financeiro"
  | "doacoes"
  | "infobanc"
  | "agenda";

const NAV_GROUPS: {
  label: string;
  items: { id: CasarotariaTab; label: string }[];
}[] = [
  {
    label: "CADASTROS",
    items: [
      { id: "pessoas", label: "Pessoas" },
      { id: "empresas", label: "Empresas" },
      { id: "associados", label: "Associados" },
      { id: "familiares", label: "Familiares" },
      { id: "clubes", label: "Clubes" },
      { id: "produtos", label: "Produtos" },
    ],
  },
  {
    label: "MOVIMENTOS",
    items: [
      { id: "financeiro", label: "Financeiro" },
      { id: "doacoes", label: "Doações" },
      { id: "infobanc", label: "Dados Bancários" },
    ],
  },
  {
    label: "AGENDAS",
    items: [{ id: "agenda", label: "Agenda" }],
  },
];

export function IconPencil({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function IconTrash({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function IconBoxCheck() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconCalendar() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

export function IconHeartHand() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M11 14 8.5 11.5a2.12 2.12 0 0 1 3-3L14 11" />
      <path d="M17 10.5a2.12 2.12 0 0 1 3 3L12 21.5 4.5 14a2.12 2.12 0 0 1 3-3L11 14.5" />
    </svg>
  );
}

export function IconWallet() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M20 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1Z" />
      <path d="M16 12h4" />
      <path d="M3 9V6a1 1 0 0 1 1-1h14" />
    </svg>
  );
}

type Kpi = {
  label: string;
  value: string;
  icon: ReactNode;
};

export function CasarotariaKpis({ items }: { items: Kpi[] }) {
  return (
    <div className="cr-kpi-grid">
      {items.map((k) => (
        <article key={k.label} className="cr-kpi-card">
          <div className="cr-kpi-icon">{k.icon}</div>
          <p className="cr-kpi-label">{k.label}</p>
          <p className="cr-kpi-value">{k.value}</p>
        </article>
      ))}
    </div>
  );
}

export function CasarotariaNav({
  tab,
  onTab,
}: {
  tab: CasarotariaTab;
  onTab: (t: CasarotariaTab) => void;
}) {
  return (
    <nav className="cr-nav" aria-label="Menu Casa Rotária">
      {NAV_GROUPS.map((g) => (
        <div
          key={g.label}
          className="cr-nav-group"
          role="group"
          aria-label={g.label}
        >
          <span className="cr-nav-group-label">{g.label}</span>
          <div className="cr-nav-links" role="tablist">
            {g.items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`cr-nav-link${tab === item.id ? " is-active" : ""}`}
                onClick={() => onTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

type CrudShellProps = {
  title: string;
  count: number;
  mode: "list" | "form";
  onNovo?: () => void;
  toolbar?: ReactNode;
  children: ReactNode;
};

/** Title + "N registro(s)" + green + Novo; content = table or form. */
export function CasarotariaCrudShell({
  title,
  count,
  mode,
  onNovo,
  toolbar,
  children,
}: CrudShellProps) {
  return (
    <section className="cr-card cr-crud">
      <header className="cr-crud-head">
        <div>
          <h2 className="cr-crud-title">{title}</h2>
          <p className="cr-crud-count">{count} registro(s)</p>
        </div>
        {mode === "list" && onNovo ? (
          <button type="button" className="cr-btn-novo" onClick={onNovo}>
            + Novo
          </button>
        ) : null}
      </header>
      {toolbar ? <div className="cr-crud-toolbar">{toolbar}</div> : null}
      {children}
    </section>
  );
}

export function CasarotariaTable({
  columns,
  children,
  empty,
  isEmpty,
}: {
  columns: string[];
  children: ReactNode;
  empty?: string;
  isEmpty?: boolean;
}) {
  return (
    <div className="cr-table-wrap">
      <table className="cr-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
            <th className="cr-table-actions" aria-label="Ações" />
          </tr>
        </thead>
        <tbody>
          {isEmpty ? (
            <tr>
              <td colSpan={columns.length + 1} className="cr-table-empty">
                {empty ?? "Nenhum registro."}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

export function CasarotariaRowActions({
  onEdit,
  onDelete,
  disabled,
  deleteDisabled,
}: {
  onEdit: () => void;
  onDelete: () => void;
  disabled?: boolean;
  /** Softseek may return unlinked shared cdpes — hide trash until vínculo exists. */
  deleteDisabled?: boolean;
}) {
  return (
    <td className="cr-table-actions">
      <button
        type="button"
        className="cr-icon-btn"
        title="Editar"
        aria-label="Editar"
        disabled={disabled}
        onClick={onEdit}
      >
        <IconPencil />
      </button>
      <button
        type="button"
        className="cr-icon-btn cr-icon-btn-danger"
        title={
          deleteDisabled
            ? "Sem vínculo local — grave para vincular, depois exclua o vínculo"
            : "Excluir"
        }
        aria-label="Excluir"
        disabled={disabled || deleteDisabled}
        onClick={onDelete}
      >
        <IconTrash />
      </button>
    </td>
  );
}

export function CasarotariaFormActions({
  saving,
  onCancel,
  saveLabel = "Salvar registro",
}: {
  saving?: boolean;
  onCancel: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="cr-form-actions">
      <button type="submit" className="cr-btn-save" disabled={saving}>
        {saving ? "Salvando…" : saveLabel}
      </button>
      <button
        type="button"
        className="cr-btn-cancel"
        disabled={saving}
        onClick={onCancel}
      >
        Cancelar
      </button>
    </div>
  );
}

export function CasarotariaLogoutButton() {
  return (
    <button
      type="button"
      className="cr-logout"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/portal/casarotaria";
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden
      >
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M16 17l5-5-5-5" />
        <path d="M21 12H9" />
      </svg>
      Sair
    </button>
  );
}

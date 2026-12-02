"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type SoftSeekOption = {
  id: string | number;
  label: string;
  detail?: string;
};

type Props = {
  options: SoftSeekOption[];
  open: boolean;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: SoftSeekOption, index: number) => void;
  onClose: () => void;
  truncated?: boolean;
  emptyHint?: string;
  /** When true, trap ↑/↓/Enter/Escape on the companion input. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
  footer?: ReactNode;
};

/**
 * Clipper SoftSeek-style result list: ↑/↓ move, Enter confirms, Esc closes.
 * Pair with a search input that calls onKeyDown={comboKeyHandler}.
 */
export function SoftSeekCombo({
  options,
  open,
  activeIndex,
  onActiveIndexChange,
  onSelect,
  onClose,
  truncated,
  emptyHint,
  footer,
}: Props) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-softseek-index="${activeIndex}"]`,
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  if (!open) return null;

  function handleComboKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  if (options.length === 0) {
    return (
      <div
        className="softseek-combo"
        role="status"
        onKeyDown={handleComboKeyDown}
      >
        <p className="softseek-empty">
          {emptyHint ?? "Nenhum registro encontrado."}
        </p>
        {footer}
      </div>
    );
  }

  return (
    <div className="softseek-combo" onKeyDown={handleComboKeyDown}>
      <ul
        ref={listRef}
        id={listId}
        className="softseek-list"
        role="listbox"
        aria-label="Resultados da busca"
      >
        {options.map((opt, index) => {
          const active = index === activeIndex;
          return (
            <li key={String(opt.id)} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={active}
                data-softseek-index={index}
                className={
                  active ? "softseek-option is-active" : "softseek-option"
                }
                onMouseEnter={() => onActiveIndexChange(index)}
                onClick={() => onSelect(opt, index)}
              >
                <span className="softseek-label">{opt.label}</span>
                {opt.detail ? (
                  <span className="softseek-detail">{opt.detail}</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {truncated ? (
        <p className="softseek-hint">
          Lista truncada — refine o texto para menos resultados.
        </p>
      ) : (
        <p className="softseek-hint">
          ↑ ↓ para navegar · Enter para confirmar · Esc para fechar
        </p>
      )}
      {footer}
    </div>
  );
}

/** Keyboard handler for the softseek search input. */
export function softSeekKeyDown(
  e: KeyboardEvent<HTMLInputElement>,
  opts: {
    open: boolean;
    options: SoftSeekOption[];
    activeIndex: number;
    onActiveIndexChange: (index: number) => void;
    onSelect: (option: SoftSeekOption, index: number) => void;
    onClose: () => void;
    /** When false, Enter submits the search form instead of selecting. */
    selectOnEnter?: boolean;
  },
): void {
  const {
    open,
    options,
    activeIndex,
    onActiveIndexChange,
    onSelect,
    onClose,
    selectOnEnter = true,
  } = opts;
  if (!open || options.length === 0) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    onActiveIndexChange(
      activeIndex < options.length - 1 ? activeIndex + 1 : 0,
    );
    return;
  }
  if (e.key === "ArrowUp") {
    e.preventDefault();
    onActiveIndexChange(
      activeIndex > 0 ? activeIndex - 1 : options.length - 1,
    );
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    onClose();
    return;
  }
  if (e.key === "Enter" && selectOnEnter) {
    e.preventDefault();
    const opt = options[activeIndex];
    if (opt) onSelect(opt, activeIndex);
  }
}

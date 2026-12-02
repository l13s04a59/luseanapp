"use client";

import { useEffect, useRef } from "react";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/** Single-letter hotkeys (case-insensitive); ignored while typing in a field. */
export function useHotkeys(
  keys: Record<string, () => void>,
  enabled: boolean,
): void {
  const ref = useRef(keys);
  ref.current = keys;

  useEffect(() => {
    if (!enabled) return;
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      const fn = ref.current[e.key.toLowerCase()];
      if (!fn) return;
      e.preventDefault();
      fn();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

type Props = {
  question: string;
  onYes: () => void;
  onNo: () => void;
  disabled?: boolean;
  /** Extra context under the question. */
  hint?: string;
};

/** "Gravar (S/N)" style prompt: two buttons with S / N keyboard shortcuts. */
export function YesNoPrompt({ question, onYes, onNo, disabled, hint }: Props) {
  useHotkeys({ s: onYes, n: onNo }, !disabled);
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    noRef.current?.focus();
  }, [question]);

  return (
    <div className="portal-yn" role="group" aria-label={question}>
      <p className="portal-yn-question">
        {question} <span className="portal-yn-keys">(S/N)</span>
      </p>
      {hint ? <p className="portal-data-hint">{hint}</p> : null}
      <div className="portal-manut-actions">
        <button
          type="button"
          className="portal-btn"
          disabled={disabled}
          onClick={onYes}
        >
          Sim (S)
        </button>
        <button
          ref={noRef}
          type="button"
          className="portal-btn portal-btn-secondary"
          disabled={disabled}
          onClick={onNo}
        >
          Não (N)
        </button>
      </div>
    </div>
  );
}

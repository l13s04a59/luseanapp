"use client";

import { useEffect, useState } from "react";
import { brDateToIso, isoToBrDate, maskBrDate } from "@/lib/br-date";

type Props = {
  /** ISO YYYY-MM-DD or empty string. */
  value: string;
  onChange: (isoOrEmpty: string) => void;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  "aria-describedby"?: string;
};

/**
 * Date field for portal maintenance: display/accept dd/mm/aaaa;
 * parent state stays YYYY-MM-DD (or "") for API/DB.
 */
export function PortalDateInput({
  value,
  onChange,
  disabled,
  required,
  id,
  name,
  "aria-describedby": ariaDescribedBy,
}: Props) {
  const [text, setText] = useState(() => isoToBrDate(value));

  useEffect(() => {
    setText(isoToBrDate(value));
  }, [value]);

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="dd/mm/aaaa"
      maxLength={10}
      value={text}
      disabled={disabled}
      required={required}
      aria-describedby={ariaDescribedBy}
      onChange={(e) => {
        const masked = maskBrDate(e.target.value);
        setText(masked);
        if (!masked) {
          onChange("");
          return;
        }
        const iso = brDateToIso(masked);
        if (iso) onChange(iso);
      }}
      onBlur={() => {
        if (!text) {
          onChange("");
          return;
        }
        const iso = brDateToIso(text);
        if (iso) {
          setText(isoToBrDate(iso));
          onChange(iso);
          return;
        }
        // Incomplete/invalid → revert to last committed ISO display.
        setText(isoToBrDate(value));
      }}
    />
  );
}

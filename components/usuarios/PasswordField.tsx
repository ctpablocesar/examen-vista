"use client";

import { useState } from "react";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function generatePassword(length = 12) {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let out = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  if (!/\d/.test(out)) out = out.slice(0, -1) + String(bytes[0] % 10);
  if (!/[A-Za-z]/.test(out)) out = "a" + out.slice(1);
  return out;
}

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  autoFocus?: boolean;
};

export function PasswordField({ id, label, value, onChange, onBlur, error, autoFocus }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <div className="flex items-end justify-between gap-2">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <div className="flex gap-1">
          <button type="button" className="btn btn-ghost btn-sm min-h-7 px-2 text-xs" onClick={() => setVisible((v) => !v)} aria-controls={id}>
            {visible ? "Ocultar" : "Mostrar"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-7 px-2 text-xs"
            onClick={() => {
              onChange(generatePassword());
              setVisible(true);
            }}
          >
            Generar
          </button>
        </div>
      </div>
      <input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        className="line-input font-medium tracking-wide"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        data-autofocus={autoFocus ? true : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-brand-muted">
        Mínimo 8 caracteres, con letras y números. Compártela con la persona en privado.
      </p>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

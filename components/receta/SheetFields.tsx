"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { fieldId, useSheet } from "./sheet-context";

/** Reduce el tamaño de letra si el valor no cabe en la línea (sólo lectura / impresión). */
function FitValue({ value, className = "rs-value" }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = "";
    let size = parseFloat(getComputedStyle(el).fontSize);
    const min = size * 0.62;
    while (el.scrollWidth > el.clientWidth + 0.5 && size > min) {
      size -= 0.25;
      el.style.fontSize = `${size}px`;
    }
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}

type LineProps = {
  name: string;
  label?: ReactNode;
  /** Etiqueta accesible completa cuando la visible es ambigua (ej. "OD"). */
  a11y?: string;
  className?: string;
  center?: boolean;
  type?: "text" | "date" | "tel";
  inputMode?: "text" | "decimal" | "numeric" | "tel";
  maxLength?: number;
  format?: (value: string) => string;
  labelClassName?: string;
  style?: CSSProperties;
  autoFocus?: boolean;
};

/** Etiqueta impresa + línea para escribir. */
export function Line({
  name,
  label,
  a11y,
  className = "",
  center,
  type = "text",
  inputMode,
  maxLength,
  format,
  labelClassName = "",
  style,
  autoFocus,
}: LineProps) {
  const { mode, bind } = useSheet();
  const id = fieldId(name);
  return (
    <div className={`rs-line ${center ? "rs-center" : ""} ${className}`} style={style}>
      {label != null ? (
        mode === "edit" ? (
          <label htmlFor={id} className={`rs-label ${labelClassName}`}>
            {label}
          </label>
        ) : (
          <span className={`rs-label ${labelClassName}`}>{label}</span>
        )
      ) : null}
      {bind(name, ({ value, onChange, onBlur, error }) => (
        <span className="rs-fill" data-invalid={error ? "true" : undefined}>
          {mode === "edit" ? (
            <>
              <input
                id={id}
                name={name}
                className="rs-input"
                type={type}
                inputMode={inputMode}
                maxLength={maxLength}
                autoComplete="off"
                autoFocus={autoFocus}
                value={value}
                onChange={(e) => onChange?.(e.target.value)}
                onBlur={onBlur}
                aria-label={a11y}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-err` : undefined}
              />
              {error ? (
                <span id={`${id}-err`} className="rs-err" role="alert">
                  {error}
                </span>
              ) : null}
            </>
          ) : (
            <FitValue value={format ? format(value) : value} />
          )}
        </span>
      ))}
    </div>
  );
}

/** Celda de la tabla Rx (ESF, CYL, EJE, ADD). */
export function RxCell({ name, a11y, inputMode = "decimal", maxLength = 8 }: { name: string; a11y: string; inputMode?: "decimal" | "numeric"; maxLength?: number }) {
  const { mode, bind } = useSheet();
  const id = fieldId(name);
  return (
    <td>
      {bind(name, ({ value, onChange, onBlur, error }) => (
        <span className="rs-fill" data-invalid={error ? "true" : undefined}>
          {mode === "edit" ? (
            <>
              <input
                id={id}
                name={name}
                className="rs-input"
                inputMode={inputMode}
                maxLength={maxLength}
                autoComplete="off"
                value={value}
                onChange={(e) => onChange?.(e.target.value)}
                onBlur={onBlur}
                aria-label={a11y}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-err` : undefined}
              />
              {error ? (
                <span id={`${id}-err`} className="rs-err" role="alert">
                  {error}
                </span>
              ) : null}
            </>
          ) : (
            <FitValue value={value} />
          )}
        </span>
      ))}
    </td>
  );
}

/** Opciones de micas con círculo tipo radio. */
export function Micas({ options }: { options: string[] }) {
  const { mode, bind } = useSheet();
  return bind("micas", ({ value, onChange, onBlur, error }) => {
    const extra = value && !options.some((o) => o.toUpperCase() === value.toUpperCase()) ? value : null;
    const list = extra ? [...options, extra] : options;
    return (
      <fieldset className="rs-micas" aria-describedby={error ? "rs-micas-err" : undefined}>
        <legend className="rs-micas-title">Micas</legend>
        <ul className="rs-micas-list">
          {list.map((option) => {
            const checked = value.toUpperCase() === option.toUpperCase();
            return (
              <li
                key={option}
                className={`rs-mica ${option === extra ? "rs-mica-extra" : ""}`}
                data-checked={checked ? "true" : undefined}
                data-mode={mode}
              >
                {mode === "edit" ? (
                  <input
                    type="radio"
                    name="micas"
                    value={option}
                    checked={checked}
                    aria-label={option}
                    onChange={() => onChange?.(option)}
                    onClick={() => {
                      if (checked) onChange?.("");
                    }}
                    onBlur={onBlur}
                  />
                ) : null}
                <span className="rs-dot" aria-hidden />
                <span className="rs-label">
                  {option}
                  {mode !== "edit" && checked ? <span className="sr-only"> (seleccionada)</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
        {error ? (
          <span id="rs-micas-err" className="rs-err" role="alert" style={{ position: "static", display: "inline-block", marginTop: "1mm" }}>
            {error}
          </span>
        ) : null}
      </fieldset>
    );
  });
}

/** Área con renglones (texto multilínea sobre líneas para escribir). */
export function Ruled({
  name,
  label,
  lines,
  indent,
  className = "",
  maxLength,
  a11y,
}: {
  name: string;
  label?: string;
  lines: number;
  indent?: string;
  className?: string;
  maxLength?: number;
  a11y?: string;
}) {
  const { mode, bind } = useSheet();
  const id = fieldId(name);
  const style = {
    height: `calc(var(--rs-ruled) * ${lines})`,
    ...(indent ? { "--rs-indent": indent } : {}),
  } as CSSProperties;
  return bind(name, ({ value, onChange, onBlur, error }) => (
    <div className={`rs-ruled ${className}`} style={style} data-invalid={error ? "true" : undefined}>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="rs-rule" aria-hidden style={{ top: `calc(var(--rs-ruled) * ${i + 1} - var(--rs-hair))` }} />
      ))}
      {label ? (
        mode === "edit" ? (
          <label htmlFor={id} className="rs-label">
            {label}
          </label>
        ) : (
          <span className="rs-label">{label}</span>
        )
      ) : null}
      {mode === "edit" ? (
        <>
          <textarea
            id={id}
            name={name}
            value={value}
            maxLength={maxLength}
            onChange={(e) => onChange?.(e.target.value)}
            onBlur={onBlur}
            aria-label={a11y}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            spellCheck
          />
          {error ? (
            <span id={`${id}-err`} className="rs-err" role="alert">
              {error}
            </span>
          ) : null}
        </>
      ) : (
        <div className="rs-ruled-text">{value}</div>
      )}
    </div>
  ));
}

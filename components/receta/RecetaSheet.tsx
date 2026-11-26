"use client";

/* eslint-disable @next/next/no-img-element -- logo servido por /api/brand/logo */
import type { CSSProperties } from "react";
import type { Brand } from "@/lib/brand-types";
import { WORDMARK_FONT_VARS, wordmarkScale } from "@/lib/wordmark";
import { formatFecha } from "@/schemas/receta";
import { readonlyBinder, SheetProvider, type SheetBinder, type SheetMode } from "./sheet-context";
import { Line, Micas, Ruled, RxCell } from "./SheetFields";
import "./receta-sheet.css";

export type SheetSides = "front" | "back" | "both";

type Props = {
  mode: SheetMode;
  brand: Brand;
  /** Valores para modo readonly/print. */
  values?: unknown;
  /** Binder para modo edit (lo provee RecetaForm con TanStack Form). */
  bind?: SheetBinder;
  sides?: SheetSides;
  className?: string;
  style?: CSSProperties;
};

/**
 * Réplica del formato impreso "EXAMEN DE LA VISTA" (frente y reverso).
 * El mismo componente sirve para capturar, ver e imprimir, así pantalla e impresión coinciden.
 */
export function RecetaSheet({ mode, brand, values, bind, sides = "both", className = "", style }: Props) {
  const binder = bind ?? readonlyBinder(values);
  return (
    <SheetProvider mode={mode} bind={binder}>
      <div className={`rs ${className}`} style={style} data-mode={mode}>
        {sides !== "back" ? <SheetFront brand={brand} /> : null}
        {sides !== "front" ? <SheetBack brand={brand} /> : null}
      </div>
    </SheetProvider>
  );
}

function SheetHeader({ brand }: { brand: Brand }) {
  const p = brand.professional;
  const showImage = brand.logoUrl && !brand.useWordmark;
  return (
    <header className="rs-head">
      <div className="rs-logo">
        {showImage ? (
          <img src={brand.logoUrl!} alt={brand.name} />
        ) : (
          <span
            className="wordmark"
            style={{
              fontFamily: `${WORDMARK_FONT_VARS[brand.wordmarkFont]}, cursive`,
              fontSize: `${(25 * wordmarkScale(brand.name)).toFixed(1)}pt`,
            }}
          >
            {brand.name}
          </span>
        )}
      </div>
      <div className="rs-pro">
        <div className="rs-pro-name">
          {p.title} {p.name}
        </div>
        <div>
          {p.address}
          {"   "}TEL. {p.phone}
        </div>
        <div>{p.city}</div>
        {p.cedula ? <div>Céd. Prof. {p.cedula}</div> : null}
        {brand.tagline ? <div>{brand.tagline}</div> : null}
      </div>
    </header>
  );
}

function SheetFront({ brand }: { brand: Brand }) {
  return (
    <section className="rs-page rs-front" aria-label="Frente del examen">
      <div className="rs-frame">
        <div className="rs-frame-inner">
          <SheetHeader brand={brand} />
          <div className="rs-divider" />

          <div className="rs-title-row">
            <h2 className="rs-title">Examen de la vista</h2>
            <Line name="fecha" label="Fecha:" type="date" format={formatFecha} labelClassName="rs-cap-none" />
          </div>

          <Line name="nombre" label="Nombre" className="rs-name" maxLength={120} />

          <div className="rs-grid">
            {/* Fila 1 */}
            <div className="rs-section-label" style={{ gridColumn: 1, gridRow: 1 }}>
              <span className="rs-label">AV S/C</span>
            </div>
            <div className="rs-section-label" style={{ gridColumn: 2, gridRow: 1 }}>
              <span className="rs-label rs-cap-none">Rx ANTERIOR</span>
            </div>
            <Line name="tel" label="Tel." type="tel" inputMode="tel" maxLength={20} style={{ gridColumn: 3, gridRow: 1 }} />

            {/* Filas 2-3: OD / OI */}
            <Line name="avSC.od" label="OD" a11y="AV S/C, ojo derecho" className="rs-eye" maxLength={20} style={{ gridColumn: 1, gridRow: 2 }} />
            <Line name="avSC.oi" label="OI" a11y="AV S/C, ojo izquierdo" className="rs-eye" maxLength={20} style={{ gridColumn: 1, gridRow: 3 }} />
            <Line name="rxAnterior.od" label="OD" a11y="Rx anterior, ojo derecho" className="rs-eye" maxLength={60} style={{ gridColumn: 2, gridRow: 2 }} />
            <Line name="rxAnterior.oi" label="OI" a11y="Rx anterior, ojo izquierdo" className="rs-eye" maxLength={60} style={{ gridColumn: 2, gridRow: 3 }} />

            {/* Tabla Rx */}
            <div className="rs-rx-wrap">
              <table className="rs-rx">
                <caption className="sr-only">Graduación (Rx)</caption>
                <thead>
                  <tr>
                    <th scope="col" className="rs-label rs-cap-none">
                      Rx
                    </th>
                    <th scope="col" className="rs-label">
                      ESF
                    </th>
                    <th scope="col" className="rs-label">
                      CYL
                    </th>
                    <th scope="col" className="rs-label">
                      EJE
                    </th>
                    <th scope="col" className="rs-label">
                      ADD.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(["od", "oi"] as const).map((eye) => {
                    const eyeLabel = eye === "od" ? "ojo derecho" : "ojo izquierdo";
                    return (
                      <tr key={eye}>
                        <th scope="row" className="rs-label">
                          {eye.toUpperCase()}
                        </th>
                        <RxCell name={`rx.${eye}.esf`} a11y={`Esfera, ${eyeLabel}`} />
                        <RxCell name={`rx.${eye}.cyl`} a11y={`Cilindro, ${eyeLabel}`} />
                        <RxCell name={`rx.${eye}.eje`} a11y={`Eje, ${eyeLabel}`} inputMode="numeric" maxLength={4} />
                        <RxCell name={`rx.${eye}.add`} a11y={`Adición, ${eyeLabel}`} />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="rs-dist">
              <Line name="di" label="DI" a11y="Distancia interpupilar (DI)" maxLength={20} />
              <Line name="alturaBif" label="Altura BIF" maxLength={20} />
            </div>

            <Micas options={brand.micasOptions} />
          </div>

          <div className="rs-lower">
            <div>
              <div className="rs-avcc">
                <span className="rs-label" style={{ alignSelf: "end", paddingBottom: "0.45mm" }}>
                  AV C/C
                </span>
                <Line name="avCC.od" label="OD" a11y="AV C/C, ojo derecho" className="rs-eye" maxLength={20} />
                <Line name="avCC.oi" label="OI" a11y="AV C/C, ojo izquierdo" className="rs-eye rs-eye-offset" maxLength={20} />
              </div>

              <span className="rs-label rs-strong rs-kera-title">Queratometrías</span>
              {(["od", "oi"] as const).map((eye) => (
                <div key={eye} className="rs-kera-row">
                  <Line
                    name={`queratometrias.${eye}.valor`}
                    label={eye.toUpperCase()}
                    a11y={`Queratometría, ${eye === "od" ? "ojo derecho" : "ojo izquierdo"}`}
                    className="rs-eye"
                    maxLength={30}
                  />
                  <Line
                    name={`queratometrias.${eye}.ac`}
                    label="AC"
                    a11y={`Queratometría AC, ${eye === "od" ? "ojo derecho" : "ojo izquierdo"}`}
                    maxLength={30}
                  />
                </div>
              ))}
            </div>
            <div className="rs-back-note">
              Observaciones
              <br />a la vuelta
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SheetBack({ brand }: { brand: Brand }) {
  return (
    <section className="rs-page rs-reverse" aria-label="Reverso del examen">
      <div className="rs-frame">
        <div className="rs-frame-inner">
          <div className="rs-back">
            <h2 className="rs-back-title">Observaciones:</h2>
            <Line name="hipertenso" label="Hipertenso (A)" className="rs-w-58" maxLength={60} />
            <Line name="diabetico" label="Diabético (A)" className="rs-w-58" maxLength={60} />
            <Ruled name="otros" label="Algunos otros" lines={2} indent="21mm" maxLength={240} />
            <Line name="edad" label="Edad" className="rs-w-36" inputMode="numeric" maxLength={3} />
            <Line name="ocupacion" label="Ocupación" maxLength={80} />
            <Ruled name="observaciones" className="rs-notes" lines={6} maxLength={600} a11y="Observaciones adicionales" />
            <div className="rs-back-foot">
              <Line name="reviso" label="Revisó:" maxLength={80} />
              {brand.printFooter ? <p className="rs-footer-text">{brand.printFooter}</p> : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

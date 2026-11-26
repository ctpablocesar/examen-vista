export function PrintTip({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 border-l-[3px] border-brand-accent bg-brand-surface px-3 py-2 text-sm text-brand-text print:hidden ${className}`}>
      <span>
        <strong className="font-semibold">Tip:</strong> en el diálogo de impresión selecciona papel <strong>A6</strong>, escala{" "}
        <strong>100 %</strong> y <strong>sin márgenes</strong>. Para frente y reverso activa “doble cara”; si el reverso sale de cabeza, cambia el borde de volteo.
      </span>
    </p>
  );
}

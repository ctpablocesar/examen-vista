"use client";

import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/Dialog";
import { EyeIcon, PlusIcon, PrinterIcon } from "@/components/ui/icons";

type Props = {
  open: boolean;
  recetaId: string | null;
  mode: "create" | "update";
  onNew: () => void;
  onView: () => void;
};

export function SaveDialog({ open, recetaId, mode, onNew, onView }: Props) {
  const router = useRouter();

  const view = () => {
    if (!recetaId) return;
    if (mode === "update") onView();
    else router.push(`/recetas/${recetaId}`);
  };

  const print = () => {
    if (recetaId) router.push(`/recetas/${recetaId}/imprimir?from=${encodeURIComponent(`/recetas/${recetaId}`)}`);
  };

  const fresh = () => {
    if (mode === "create") onNew();
    else router.push("/recetas/nueva");
  };

  return (
    <Dialog
      open={open}
      onClose={view}
      title={mode === "create" ? "Receta guardada" : "Cambios guardados"}
      description="¿Qué quieres hacer ahora?"
      footer={
        <>
          <button type="button" className="btn btn-primary" onClick={print} data-autofocus>
            <PrinterIcon size={17} />
            Imprimir examen
          </button>
          <button type="button" className="btn btn-outline" onClick={view}>
            <EyeIcon size={17} />
            Ver receta
          </button>
          <button type="button" className="btn btn-ghost" onClick={fresh}>
            <PlusIcon size={17} />
            Nueva receta
          </button>
          <p className="mt-2 w-full text-xs text-brand-muted">Enter: imprimir. Esc: ver la receta.</p>
        </>
      }
    />
  );
}

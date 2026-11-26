import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const str = (max: number) => ({ type: String, trim: true, maxlength: max, default: "" });

const Ojos = (max: number) => new Schema({ od: str(max), oi: str(max) }, { _id: false });

const Graduacion = new Schema(
  { esf: str(8), cyl: str(8), eje: str(3), add: str(8) },
  { _id: false },
);

const Queratometria = new Schema({ valor: str(30), ac: str(30) }, { _id: false });

const RecetaSchema = new Schema(
  {
    fecha: { type: Date, required: true },
    nombre: { type: String, required: true, trim: true, maxlength: 120 },
    tel: str(20),
    avSC: { type: Ojos(20), default: () => ({}) },
    rxAnterior: { type: Ojos(60), default: () => ({}) },
    rx: {
      od: { type: Graduacion, default: () => ({}) },
      oi: { type: Graduacion, default: () => ({}) },
    },
    di: str(20),
    alturaBif: str(20),
    micas: str(60),
    avCC: { type: Ojos(20), default: () => ({}) },
    queratometrias: {
      od: { type: Queratometria, default: () => ({}) },
      oi: { type: Queratometria, default: () => ({}) },
    },
    observaciones: str(600),
    hipertenso: str(60),
    diabetico: str(60),
    otros: str(240),
    edad: str(3),
    ocupacion: str(80),
    reviso: str(80),
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

RecetaSchema.index({ nombre: "text" }, { default_language: "spanish" });
RecetaSchema.index({ nombre: 1 });
RecetaSchema.index({ tel: 1 });
RecetaSchema.index({ fecha: -1, createdAt: -1 });

export type RecetaDoc = InferSchemaType<typeof RecetaSchema> & { _id: mongoose.Types.ObjectId };

export const Receta: Model<RecetaDoc> =
  (mongoose.models.Receta as Model<RecetaDoc>) ?? mongoose.model<RecetaDoc>("Receta", RecetaSchema);

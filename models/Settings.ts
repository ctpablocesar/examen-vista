import mongoose, { Schema, type Model } from "mongoose";
import type { BrandColors, BrandProfessional, PrintMode, WordmarkFont } from "@/brand.config";

export const SETTINGS_KEY = "singleton";

export type SettingsDoc = {
  _id: mongoose.Types.ObjectId;
  key: string;
  brand: {
    name?: string;
    tagline?: string;
    wordmarkFont?: WordmarkFont;
    useWordmark?: boolean;
    logo?: { data: string; mimeType: string; hash: string } | null;
  };
  colors?: Partial<BrandColors>;
  professional?: Partial<BrandProfessional>;
  micasOptions?: string[];
  printFooter?: string;
  printMode?: PrintMode;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

const SettingsSchema = new Schema<SettingsDoc>(
  {
    key: { type: String, required: true, unique: true, default: SETTINGS_KEY },
    brand: {
      name: String,
      tagline: String,
      wordmarkFont: String,
      useWordmark: { type: Boolean, default: false },
      logo: {
        type: new Schema({ data: String, mimeType: String, hash: String }, { _id: false }),
        default: null,
      },
    },
    colors: {
      primary: String,
      primaryForeground: String,
      accent: String,
      background: String,
      surface: String,
      text: String,
      border: String,
      danger: String,
      success: String,
    },
    professional: {
      name: String,
      title: String,
      cedula: String,
      address: String,
      phone: String,
      city: String,
    },
    micasOptions: [String],
    printFooter: String,
    printMode: { type: String, enum: ["color", "mono"] },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export const Settings: Model<SettingsDoc> =
  (mongoose.models.Settings as Model<SettingsDoc>) ??
  mongoose.model<SettingsDoc>("Settings", SettingsSchema);

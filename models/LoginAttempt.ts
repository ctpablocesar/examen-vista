import mongoose, { Schema, type Model } from "mongoose";

export type LoginAttemptDoc = { key: string; count: number; expiresAt: Date };

const LoginAttemptSchema = new Schema<LoginAttemptDoc>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

// MongoDB borra el documento automáticamente al llegar a expiresAt.
LoginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const LoginAttempt: Model<LoginAttemptDoc> =
  (mongoose.models.LoginAttempt as Model<LoginAttemptDoc>) ??
  mongoose.model<LoginAttemptDoc>("LoginAttempt", LoginAttemptSchema);

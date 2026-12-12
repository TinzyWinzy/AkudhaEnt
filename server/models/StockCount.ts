import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IStockCount extends Document {
  organizationId: string;
  actorId: string;
  syncId: string;
  countDate: Date;
  rawCountedKg: number;
  finishedCountedUnits: number;
  rawSystemKg?: number;
  finishedSystemUnits?: number;
  rawVarianceKg?: number;
  finishedVarianceUnits?: number;
  countedBy: string;
  secondCounter: string;
  flagged?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const StockCountSchema = new Schema<IStockCount>(
  {
    organizationId: { type: String, required: true, index: true },
    actorId: { type: String, required: true },
    syncId: { type: String, required: true, trim: true },
    countDate: { type: Date, required: true, default: Date.now },
    rawCountedKg: { type: Number, required: true, min: 0 },
    finishedCountedUnits: { type: Number, required: true, min: 0 },
    rawSystemKg: { type: Number, min: 0 },
    finishedSystemUnits: { type: Number, min: 0 },
    rawVarianceKg: { type: Number },
    finishedVarianceUnits: { type: Number },
    countedBy: { type: String, required: true, trim: true },
    secondCounter: { type: String, required: true, trim: true },
    flagged: { type: Boolean, default: false },
  },
  { timestamps: true }
);
StockCountSchema.index({ organizationId: 1, syncId: 1 }, { unique: true });

export const StockCountModel: Model<IStockCount> =
  mongoose.models.StockCount || mongoose.model<IStockCount>('StockCount', StockCountSchema);

import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IPushSubscription extends Document {
  organizationId: string;
  actorId: string;
  staffId?: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt?: Date;
  updatedAt?: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    organizationId: { type: String, required: true, index: true },
    actorId: { type: String, required: true },
    staffId: { type: String, trim: true },
    endpoint: { type: String, required: true, trim: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
  },
  { timestamps: true }
);

export const PushSubscriptionModel: Model<IPushSubscription> =
  mongoose.models.PushSubscription || mongoose.model<IPushSubscription>('PushSubscription', PushSubscriptionSchema);

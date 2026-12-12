import mongoose, { Schema, Document, Model } from 'mongoose';

export interface WebsiteOrderItem {
  name: string;
  size: string;
  qty: number;
  priceUsd?: number;
}

export interface IWebsiteOrder extends Document {
  organizationId: string;
  orderRef: string;
  items: WebsiteOrderItem[];
  totalUnits: number;
  totalAmountUsd?: number;
  customerNote?: string;
  source: string;
  status: 'new' | 'fulfilled' | 'paid';
  paidAt?: Date;
  paymentReference?: string;
  paymentLinkId?: string;
  paymentCheckoutUrl?: string;
  paymentShortUrl?: string;
  paymentStatus?: string;
  webhookEventIds?: string[];
  fulfilledBy?: string;
  fulfilledAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const WebsiteOrderItemSchema = new Schema<WebsiteOrderItem>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    size: { type: String, required: true, trim: true, maxlength: 40 },
    qty: { type: Number, required: true, min: 1, max: 999 },
    priceUsd: { type: Number, min: 0, max: 1_000_000 },
  },
  { _id: false }
);

const WebsiteOrderSchema = new Schema<IWebsiteOrder>(
  {
    organizationId: { type: String, required: true, index: true, default: 'akudha' },
    orderRef: { type: String, required: true, unique: true, trim: true },
    items: { type: [WebsiteOrderItemSchema], required: true, validate: (items: WebsiteOrderItem[]) => items.length >= 1 && items.length <= 20 },
    totalUnits: { type: Number, required: true, min: 1 },
    totalAmountUsd: { type: Number, min: 0 },
    customerNote: { type: String, trim: true, maxlength: 280 },
    source: { type: String, required: true, default: 'website-cart' },
    status: { type: String, enum: ['new', 'fulfilled', 'paid'], default: 'new', index: true },
    paidAt: { type: Date },
    paymentReference: { type: String, trim: true },
    paymentLinkId: { type: String, trim: true },
    paymentCheckoutUrl: { type: String, trim: true },
    paymentShortUrl: { type: String, trim: true },
    paymentStatus: { type: String, trim: true },
    webhookEventIds: { type: [String], default: [] },
    fulfilledBy: { type: String, trim: true },
    fulfilledAt: { type: Date },
  },
  { timestamps: true }
);

export const WebsiteOrderModel: Model<IWebsiteOrder> =
  mongoose.models.WebsiteOrder || mongoose.model<IWebsiteOrder>('WebsiteOrder', WebsiteOrderSchema);

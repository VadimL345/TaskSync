import mongoose, { Schema, Document } from 'mongoose';

export interface IWebhookDelivery {
  deliveryId: string;
  event: string;
  status: 'success' | 'failure';
  receivedAt: Date;
  errorMessage?: string;
}

export interface IIntegration extends Document {
  workspace: mongoose.Types.ObjectId;
  provider: 'github' | 'gitlab';
  accessToken: string;       // stored encrypted if ENCRYPTION_KEY is set
  refreshToken?: string;     // stored encrypted if ENCRYPTION_KEY is set
  connectedRepos: Array<{
    repoId: string;
    fullName: string;
    webhookId?: string;
  }>;
  webhookDeliveries: IWebhookDelivery[];
  createdAt: Date;
  updatedAt: Date;
}

const WebhookDeliverySchema = new Schema<IWebhookDelivery>(
  {
    deliveryId:   { type: String, required: true },
    event:        { type: String, required: true },
    status:       { type: String, enum: ['success', 'failure'], required: true },
    receivedAt:   { type: Date, default: Date.now },
    errorMessage: { type: String },
  },
  { _id: false }
);

const IntegrationSchema = new Schema<IIntegration>(
  {
    workspace:    { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    provider:     { type: String, enum: ['github', 'gitlab'], required: true },
    accessToken:  { type: String, required: true },
    refreshToken: { type: String },
    connectedRepos: [
      {
        repoId:    { type: String, required: true },
        fullName:  { type: String, required: true },
        webhookId: { type: String },
      },
    ],
    webhookDeliveries: { type: [WebhookDeliverySchema], default: [] },
  },
  { timestamps: true }
);

// Unique per workspace + provider
IntegrationSchema.index({ workspace: 1, provider: 1 }, { unique: true });

// Keep only the last 50 webhook delivery logs
IntegrationSchema.pre('save', function () {
  if (this.webhookDeliveries.length > 50) {
    this.webhookDeliveries = this.webhookDeliveries.slice(-50);
  }
});

export default mongoose.model<IIntegration>('Integration', IntegrationSchema);

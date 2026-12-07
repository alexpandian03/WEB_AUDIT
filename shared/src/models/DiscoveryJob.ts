import mongoose, { Schema, type InferSchemaType } from "mongoose";

const DISCOVERY_JOB_STATUSES = ["queued", "running", "completed", "failed"] as const;

const discoveryJobSchema = new Schema(
  {
    districtId: { type: Schema.Types.ObjectId, ref: "District", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    status: { type: String, required: true, enum: DISCOVERY_JOB_STATUSES },
    placesRequestsUsed: { type: Number, required: true, default: 0, min: 0 },
    companiesFound: { type: Number, required: true, default: 0, min: 0 },
    newCompaniesAdded: { type: Number, required: true, default: 0, min: 0 },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, required: true, default: () => new Date() },
    completedAt: { type: Date, default: null },
  },
  { collection: "discovery_jobs" }
);

discoveryJobSchema.index({ districtId: 1, categoryId: 1, startedAt: -1 });

export type DiscoveryJobDoc = InferSchemaType<typeof discoveryJobSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const DiscoveryJobModel =
  (mongoose.models.DiscoveryJob as mongoose.Model<DiscoveryJobDoc> | undefined) ??
  mongoose.model<DiscoveryJobDoc>("DiscoveryJob", discoveryJobSchema);

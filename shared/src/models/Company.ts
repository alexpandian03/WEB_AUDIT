import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { ISSUE_TYPES } from "../constants/issueTypes.js";
import { COMPANY_STATUSES, COPYRIGHT_STATUSES } from "../constants/statuses.js";

const companySchema = new Schema(
  {
    placeId: { type: String, required: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: null },
    address: { type: String, trim: true, default: null },
    websiteUrl: { type: String, trim: true, default: null },
    hasWebsite: { type: Boolean, required: true },
    districtId: { type: Schema.Types.ObjectId, ref: "District", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    status: {
      type: String,
      required: true,
      enum: COMPANY_STATUSES,
    },
    mainIssue: { type: String, trim: true, default: null },
    developerName: { type: String, trim: true, default: null },
    developerUrl: { type: String, trim: true, default: null },
    platform: { type: String, trim: true, default: null },
    isGenericPlatform: { type: Boolean, required: true, default: false },
    issueTypes: {
      type: [String],
      required: true,
      enum: ISSUE_TYPES,
      default: [],
    },
    copyrightYear: { type: Number, default: null },
    copyrightStatus: {
      type: String,
      enum: COPYRIGHT_STATUSES,
      default: null,
    },
    brokenLinksCount: { type: Number, required: true, default: 0, min: 0 },
    checkedLinksCount: { type: Number, required: true, default: 0, min: 0 },
    linkSslIssuesCount: { type: Number, required: true, default: 0, min: 0 },
    lastAuditedAt: { type: Date, default: null },
    claimedAt: { type: Date, default: null },
    auditAttempts: { type: Number, required: true, default: 0, min: 0, max: 3 },
  },
  { timestamps: true }
);

companySchema.index({ districtId: 1, categoryId: 1, status: 1 });
companySchema.index({ status: 1, districtId: 1, categoryId: 1 });
companySchema.index({ categoryId: 1, status: 1 });
companySchema.index({ issueTypes: 1, districtId: 1, categoryId: 1 });
companySchema.index({ name: "text" });
companySchema.index({ status: 1, claimedAt: 1, auditAttempts: 1 });
companySchema.index({ developerName: 1, districtId: 1, categoryId: 1 });
companySchema.index({ isGenericPlatform: 1, districtId: 1, categoryId: 1 });

export type CompanyDoc = InferSchemaType<typeof companySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const CompanyModel =
  (mongoose.models.Company as mongoose.Model<CompanyDoc> | undefined) ??
  mongoose.model<CompanyDoc>("Company", companySchema);

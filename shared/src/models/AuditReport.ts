import mongoose, { Schema, type InferSchemaType } from "mongoose";

const CHECK_STATUSES = ["pass", "fail", "warning", "not_found"] as const;
const REPORT_OVERALL_STATUSES = ["healthy", "has_issues", "critical"] as const;

const auditReportSchema = new Schema(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      unique: true,
    },
    auditedUrl: { type: String, required: true, trim: true },
    overallStatus: { type: String, required: true, enum: REPORT_OVERALL_STATUSES },
    mainIssue: { type: String, required: true, trim: true },
    developerName: { type: String, trim: true, default: null },
    developerUrl: { type: String, trim: true, default: null },
    platform: { type: String, trim: true, default: null },
    isGenericPlatform: { type: Boolean, required: true, default: false },
    durationMs: { type: Number, required: true, min: 0 },
    checks: {
      type: new Schema(
        {
          reachability: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            httpCode: { type: Number, default: null },
            sslValid: { type: Boolean, default: null },
            sslExpiry: { type: Date, default: null },
            errorType: { type: String, default: null },
            explanation: { type: String, required: true },
          },
          incompleteLoading: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            failedAssetsCount: { type: Number, required: true, default: 0 },
            consoleErrorsCount: { type: Number, required: true, default: 0 },
            failedUrlsSample: { type: [String], required: true, default: [] },
            explanation: { type: String, required: true },
          },
          slowLoading: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            ttfbMs: { type: Number, default: null },
            totalLoadTimeMs: { type: Number, default: null },
            lighthouseScore: { type: Number, default: null },
            explanation: { type: String, required: true },
          },
          brokenLinks: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            checkedCount: { type: Number, required: true, default: 0 },
            brokenCount: { type: Number, required: true, default: 0 },
            brokenUrlsSample: { type: [String], required: true, default: [] },
            linkSslCount: { type: Number, required: true, default: 0 },
            linkSslUrlsSample: { type: [String], required: true, default: [] },
            linkSslExplanation: { type: String, default: null },
            explanation: { type: String, required: true },
          },
          copyright: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            detectedYear: { type: Number, default: null },
            explanation: { type: String, required: true },
          },
          loadBalancer: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            isLikelyNeeded: { type: Boolean, required: true, default: false },
            cdnOrLbDetected: { type: String, default: null },
            parallelTestErrorRate: { type: Number, default: null },
            parallelTestSlowdownRatio: { type: Number, default: null },
            explanation: { type: String, required: true },
          },
          malware: {
            status: { type: String, required: true, enum: CHECK_STATUSES },
            localFlagged: { type: Boolean, required: true, default: false },
            webRiskConfirmed: { type: Boolean, required: true, default: false },
            threatTypes: { type: [String], required: true, default: [] },
            explanation: { type: String, required: true },
          },
        },
        { _id: false }
      ),
      required: true,
    },
  },
  { timestamps: true, collection: "audit_reports" }
);

export type AuditReportDoc = InferSchemaType<typeof auditReportSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const AuditReportModel =
  (mongoose.models.AuditReport as mongoose.Model<AuditReportDoc> | undefined) ??
  mongoose.model<AuditReportDoc>("AuditReport", auditReportSchema);

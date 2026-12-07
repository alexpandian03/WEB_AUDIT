import mongoose, { Schema, type InferSchemaType } from "mongoose";

const districtSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    state: { type: String, required: true, trim: true },
    subAreas: { type: [String], required: true, default: [] },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true }
);

export type DistrictDoc = InferSchemaType<typeof districtSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const DistrictModel =
  (mongoose.models.District as mongoose.Model<DistrictDoc> | undefined) ??
  mongoose.model<DistrictDoc>("District", districtSchema);

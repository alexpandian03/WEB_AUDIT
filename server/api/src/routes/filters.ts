import {
  FILTERABLE_STATUSES,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
  STATUS_LABELS,
  isValidObjectId,
} from "@web-audit/shared";
import { CategoryModel, CompanyModel, DistrictModel } from "@web-audit/shared/models";
import mongoose from "mongoose";
import { Router } from "express";
import { connectToDatabase } from "../db/connect.js";

export const filtersRouter = Router();

filtersRouter.get("/filters", async (_req, res) => {
  try {
    await connectToDatabase();
    const [districts, categories, rawDevelopers] = await Promise.all([
      DistrictModel.find({ isActive: true }, { _id: 1, name: 1, state: 1 })
        .sort({ name: 1 })
        .lean(),
      CategoryModel.find({ isActive: true }, { _id: 1, name: 1, group: 1 })
        .sort({ name: 1 })
        .lean(),
      CompanyModel.distinct("developerName", { developerName: { $ne: null } }),
    ]);

    const developers = (rawDevelopers as unknown[])
      .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
      .sort((a, b) => a.localeCompare(b));

    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate");
    res.status(200).json({
      data: {
        districts: districts.map((d) => ({
          id: String(d._id),
          name: d.name,
          state: d.state,
        })),
        categories: categories.map((c) => ({
          id: String(c._id),
          name: c.name,
          group: c.group ?? null,
        })),
        statuses: FILTERABLE_STATUSES.map((key) => ({
          key,
          label: STATUS_LABELS[key],
        })),
        issueTypes: ISSUE_TYPES.map((key) => ({
          key,
          label: ISSUE_TYPE_LABELS[key],
        })),
        developers,
      },
      meta: {},
    });
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not load filter options. Please try again.",
      },
    });
  }
});

filtersRouter.get("/categories/counts", async (req, res) => {
  const districtId =
    typeof req.query.districtId === "string" ? req.query.districtId.trim() : "";

  if (districtId && !isValidObjectId(districtId)) {
    res.status(400).json({
      error: {
        code: "INVALID_QUERY",
        message: "Invalid districtId format.",
      },
    });
    return;
  }

  try {
    await connectToDatabase();
    const matchStage = districtId
      ? { districtId: new mongoose.Types.ObjectId(districtId) }
      : {};

    const [categories, grouped] = await Promise.all([
      CategoryModel.find({}, { _id: 1, name: 1, group: 1, isActive: 1 })
        .sort({ group: 1, name: 1 })
        .lean(),
      CompanyModel.aggregate<{
        _id: mongoose.Types.ObjectId;
        totalCompanies: number;
        withWebsite: number;
        noWebsite: number;
        hasIssues: number;
        critical: number;
        pendingAudit: number;
      }>([
        { $match: matchStage },
        {
          $group: {
            _id: "$categoryId",
            totalCompanies: { $sum: 1 },
            withWebsite: { $sum: { $cond: ["$hasWebsite", 1, 0] } },
            noWebsite: { $sum: { $cond: [{ $eq: ["$status", "no_website"] }, 1, 0] } },
            hasIssues: { $sum: { $cond: [{ $eq: ["$status", "has_issues"] }, 1, 0] } },
            critical: { $sum: { $cond: [{ $eq: ["$status", "critical"] }, 1, 0] } },
            pendingAudit: { $sum: { $cond: [{ $eq: ["$status", "pending_audit"] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const statsMap = new Map(grouped.map((g) => [String(g._id), g]));

    const data = categories.map((c) => {
      const stats = statsMap.get(String(c._id));
      return {
        id: String(c._id),
        name: c.name,
        group: c.group ?? "Other",
        isActive: Boolean(c.isActive),
        totalCompanies: stats?.totalCompanies ?? 0,
        withWebsite: stats?.withWebsite ?? 0,
        noWebsite: stats?.noWebsite ?? 0,
        hasIssues: stats?.hasIssues ?? 0,
        critical: stats?.critical ?? 0,
        pendingAudit: stats?.pendingAudit ?? 0,
      };
    });

    res.status(200).json({ data, meta: { totalCategories: data.length } });
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not load category counts. Please try again.",
      },
    });
  }
});

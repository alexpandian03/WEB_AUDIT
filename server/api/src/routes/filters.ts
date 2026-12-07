import {
  FILTERABLE_STATUSES,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
  STATUS_LABELS,
} from "@web-audit/shared";
import { CategoryModel, CompanyModel, DistrictModel } from "@web-audit/shared/models";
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

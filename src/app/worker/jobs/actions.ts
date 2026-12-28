"use server";

import { getWorkerBrowseData } from "./data";

export async function loadWorkerJobPage(page: number) {
  if (!Number.isInteger(page) || page < 1) return { state: "error" as const };
  return getWorkerBrowseData(page);
}

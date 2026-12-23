/** Fields that belong to the user or a curator. A new scan must never overwrite them. */
const KEPT_FIELDS = [
  "status", "appliedAt", "cvVersionUsed", "coverLetterUsed", "followUpDate",
  "interviewDate", "outcome", "notes", "manualScore", "adminNote", "createdAt",
];

/** Combines a fresh score with what the user has already recorded for the same job. */
export function keepUserProgress(fresh: any, existing: any | undefined) {
  if (!existing) return fresh;
  const merged = { ...fresh };
  for (const field of KEPT_FIELDS) {
    if (existing[field] !== undefined) merged[field] = existing[field];
  }
  if (existing.curationStatus === "approved" || existing.curationStatus === "rejected") {
    merged.curationStatus = existing.curationStatus;
  }
  return merged;
}

import type { Database } from "@/types/database";

export type ProjectStatus = Database["public"]["Enums"]["project_status"];

export const PROJECT_STATUSES = ["planning", "active", "paused", "completed", "canceled"] as const satisfies readonly ProjectStatus[];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planejamento",
  active: "Em execução",
  paused: "Paralisada",
  completed: "Concluída",
  canceled: "Cancelada",
};

export const PROJECT_STATUS_TONES: Record<ProjectStatus, "neutral" | "brand" | "lime" | "accent" | "danger"> = {
  planning: "neutral",
  active: "brand",
  paused: "accent",
  completed: "lime",
  canceled: "danger",
};

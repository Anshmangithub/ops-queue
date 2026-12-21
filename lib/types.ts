export const SKILLS = ["api", "ui", "data", "security"] as const;
export type Skill = (typeof SKILLS)[number];
export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacity: number;
}

export interface QueueRequest {
  id: string;
  title: string;
  priority: 1 | 2 | 3;
  skill: Skill;
  effortPoints: number;
  createdAt: string;
  assignedAgentId: string | null;
  unassignedReason: UnassignedReason | null;
}

export interface AssignSummary {
  assignedCount: number;
  unassignedCount: number;
  assigned: { requestId: string; agentId: string }[];
  unassigned: { requestId: string; reason: UnassignedReason }[];
  unassignedIds: string[];
}

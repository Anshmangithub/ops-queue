import type { Agent, AssignSummary, QueueRequest } from "./types";

const idCompare = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true });

export function compareRequests(a: QueueRequest, b: QueueRequest): number {
  return (
    a.priority - b.priority ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    idCompare(a.id, b.id)
  );
}

export function computeAssignments(
  agents: Agent[],
  requests: QueueRequest[]
): AssignSummary {
  const remaining = new Map<string, number>(agents.map((a) => [a.id, a.capacity]));
  for (const r of requests) {
    if (r.assignedAgentId && remaining.has(r.assignedAgentId)) {
      remaining.set(r.assignedAgentId, remaining.get(r.assignedAgentId)! - r.effortPoints);
    }
  }

  const sortedAgents = [...agents].sort((a, b) => idCompare(a.id, b.id));
  const pending = requests.filter((r) => !r.assignedAgentId).sort(compareRequests);

  const summary: AssignSummary = {
    assignedCount: 0,
    unassignedCount: 0,
    assigned: [],
    unassigned: [],
    unassignedIds: [],
  };

  for (const req of pending) {
    const skilled = sortedAgents.filter((a) => a.skills.includes(req.skill));
    if (skilled.length === 0) {
      summary.unassigned.push({ requestId: req.id, reason: "no_matching_skill" });
      continue;
    }
    let best: Agent | null = null;
    let bestLeft = -Infinity;
    for (const a of skilled) {
      const left = remaining.get(a.id)! - req.effortPoints;
      if (left < 0) continue;
      if (left > bestLeft) {
        best = a;
        bestLeft = left;
      }
    }
    if (!best) {
      summary.unassigned.push({ requestId: req.id, reason: "no_capacity" });
      continue;
    }
    remaining.set(best.id, bestLeft);
    summary.assigned.push({ requestId: req.id, agentId: best.id });
  }

  summary.assignedCount = summary.assigned.length;
  summary.unassignedCount = summary.unassigned.length;
  summary.unassignedIds = summary.unassigned.map((u) => u.requestId);
  return summary;
}

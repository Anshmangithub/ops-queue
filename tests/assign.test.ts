import { describe, expect, it } from "vitest";
import { computeAssignments } from "../lib/assign";
import { validateNewRequest } from "../lib/validate";
import { openDb, createRequest, listRequests, listAgents, runAssignment } from "../lib/repo";
import type { Agent, QueueRequest } from "../lib/types";

const agent = (id: string, skills: Agent["skills"], capacity: number): Agent => ({
  id, name: id, skills, capacity,
});
const req = (o: Partial<QueueRequest> & { id: string }): QueueRequest => ({
  title: "Some request", priority: 2, skill: "api", effortPoints: 1,
  createdAt: "2026-11-10T09:00:00.000Z", assignedAgentId: null, unassignedReason: null, ...o,
});

describe("assignment rules", () => {
  it("records no_matching_skill when nobody has the skill", () => {
    const s = computeAssignments([agent("A1", ["api"], 5)], [req({ id: "R1", skill: "security" })]);
    expect(s.unassigned).toEqual([{ requestId: "R1", reason: "no_matching_skill" }]);
  });

  it("records no_capacity when skilled agents are too full", () => {
    const s = computeAssignments([agent("A1", ["api"], 2)], [req({ id: "R1", effortPoints: 3 })]);
    expect(s.unassigned).toEqual([{ requestId: "R1", reason: "no_capacity" }]);
  });

  it("counts effort of already-assigned requests against capacity", () => {
    const s = computeAssignments(
      [agent("A1", ["api"], 3)],
      [req({ id: "R1", effortPoints: 2, assignedAgentId: "A1" }), req({ id: "R2", effortPoints: 2 })]
    );
    expect(s.unassigned[0]).toEqual({ requestId: "R2", reason: "no_capacity" });
  });

  it("picks the agent with most capacity left after assignment", () => {
    const s = computeAssignments(
      [agent("A1", ["api"], 4), agent("A2", ["api"], 5)],
      [req({ id: "R1", effortPoints: 3 })]
    );
    expect(s.assigned).toEqual([{ requestId: "R1", agentId: "A2" }]);
  });

  it("breaks ties by lowest agent ID", () => {
    const s = computeAssignments(
      [agent("A2", ["api"], 4), agent("A1", ["api"], 4)],
      [req({ id: "R1" })]
    );
    expect(s.assigned[0].agentId).toBe("A1");
  });

  it("orders by priority, then createdAt, then id", () => {
    const agents = [agent("A1", ["api"], 2)];
    const s = computeAssignments(agents, [
      req({ id: "R3", priority: 2, createdAt: "2026-11-10T09:00:00.000Z" }),
      req({ id: "R2", priority: 2, createdAt: "2026-11-10T09:00:00.000Z" }),
      req({ id: "R1", priority: 3, createdAt: "2026-11-10T08:00:00.000Z" }),
      req({ id: "R4", priority: 1, createdAt: "2026-11-10T10:00:00.000Z" }),
    ]);
    expect(s.assigned.map((a) => a.requestId)).toEqual(["R4", "R2"]);
    expect(s.unassignedIds).toEqual(["R3", "R1"]);
  });
});

describe("validation", () => {
  const ok = { title: "Fix it", priority: 1, skill: "api", effortPoints: 3 };
  it("accepts a valid body and trims title", () => {
    const r = validateNewRequest({ ...ok, title: "  Fix it  " });
    expect(r.ok && r.value.title).toBe("Fix it");
  });
  it.each([
    [{ ...ok, title: "ab" }, "title"],
    [{ ...ok, title: "x".repeat(121) }, "title"],
    [{ ...ok, priority: 4 }, "priority"],
    [{ ...ok, priority: "1" }, "priority"],
    [{ ...ok, skill: "ops" }, "skill"],
    [{ ...ok, effortPoints: 0 }, "effortPoints"],
    [{ ...ok, effortPoints: 2.5 }, "effortPoints"],
    [{ ...ok, effortPoints: 6 }, "effortPoints"],
  ])("rejects %j", (body, field) => {
    const r = validateNewRequest(body);
    expect(!r.ok && field in r.errors).toBe(true);
  });
  it.each([null, [], "str", 5])("rejects non-object body %j", (b) => {
    expect(validateNewRequest(b).ok).toBe(false);
  });
});

describe("persistence + seed scenario", () => {
  it("produces the expected seed result and is idempotent", () => {
    const db = openDb(":memory:");
    const first = runAssignment(db);
    const state1 = listRequests(db);
    const by = Object.fromEntries(state1.map((r) => [r.id, r.assignedAgentId ?? r.unassignedReason]));
    expect(by).toEqual({
      R101: "A2", R103: "A3", R102: "A1", R107: "A1", R104: "A2", R109: "A2",
      R105: "no_matching_skill", R106: "no_capacity", R108: "no_capacity",
    });
    expect(first.assignedCount).toBe(6);
    expect(first.unassignedIds).toEqual(["R105", "R106", "R108"]);

    const second = runAssignment(db);
    expect(second.assignedCount).toBe(0);
    expect(listRequests(db)).toEqual(state1);
    expect(listAgents(db).map((a) => a.remaining)).toEqual([0, 0, 1]);
  });

  it("never reassigns existing work when new requests arrive", () => {
    const db = openDb(":memory:");
    runAssignment(db);
    const before = listRequests(db).filter((r) => r.assignedAgentId);
    const created = createRequest(db, { title: "New ui task", priority: 1, skill: "ui", effortPoints: 2 });
    expect(created.id).toBe("R110");
    runAssignment(db);
    const after = listRequests(db);
    for (const b of before) expect(after.find((r) => r.id === b.id)).toEqual(b);
    expect(after.find((r) => r.id === "R110")?.unassignedReason).toBe("no_capacity");
  });
});

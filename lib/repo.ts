import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import seed from "../seed.json";
import { computeAssignments } from "./assign";
import type { Agent, AssignSummary, QueueRequest, Skill } from "./types";
import type { NewRequestInput } from "./validate";

export function openDb(file: string): DatabaseSync {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK (capacity >= 0)
    );
    CREATE TABLE IF NOT EXISTS agent_skills (
      agent_id TEXT NOT NULL REFERENCES agents(id),
      skill TEXT NOT NULL,
      PRIMARY KEY (agent_id, skill)
    );
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL UNIQUE,
      title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
      priority INTEGER NOT NULL CHECK (priority IN (1,2,3)),
      skill TEXT NOT NULL CHECK (skill IN ('api','ui','data','security')),
      effort_points INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
      created_at TEXT NOT NULL,
      assigned_agent_id TEXT REFERENCES agents(id),
      unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill','no_capacity'))
    );
  `);
  seedIfEmpty(db);
  return db;
}

function seedIfEmpty(db: DatabaseSync) {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM agents").get() as { n: number };
  if (n > 0) return;
  db.exec("BEGIN");
  try {
    const insA = db.prepare("INSERT INTO agents (id,name,capacity) VALUES (?,?,?)");
    const insS = db.prepare("INSERT INTO agent_skills (agent_id,skill) VALUES (?,?)");
    for (const a of seed.agents) {
      insA.run(a.id, a.name, a.capacity);
      for (const s of a.skills) insS.run(a.id, s);
    }
    const insR = db.prepare(
      "INSERT INTO requests (id,seq,title,priority,skill,effort_points,created_at) VALUES (?,?,?,?,?,?,?)"
    );
    seed.requests.forEach((r, i) =>
      insR.run(r.id, i + 1, r.title, r.priority, r.skill, r.effortPoints, r.createdAt)
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

interface ReqRow {
  id: string; title: string; priority: number; skill: string;
  effort_points: number; created_at: string;
  assigned_agent_id: string | null; unassigned_reason: string | null;
}
const toRequest = (r: ReqRow): QueueRequest => ({
  id: r.id,
  title: r.title,
  priority: r.priority as 1 | 2 | 3,
  skill: r.skill as Skill,
  effortPoints: r.effort_points,
  createdAt: r.created_at,
  assignedAgentId: r.assigned_agent_id,
  unassignedReason: r.unassigned_reason as QueueRequest["unassignedReason"],
});

export function listRequests(db: DatabaseSync): QueueRequest[] {
  return (db.prepare("SELECT * FROM requests ORDER BY seq").all() as unknown as ReqRow[]).map(toRequest);
}

export function listAgents(db: DatabaseSync): (Agent & { used: number; remaining: number })[] {
  const agents = db.prepare("SELECT id,name,capacity FROM agents ORDER BY id").all() as unknown as
    { id: string; name: string; capacity: number }[];
  const skills = db.prepare("SELECT agent_id, skill FROM agent_skills ORDER BY skill").all() as unknown as
    { agent_id: string; skill: string }[];
  const used = db
    .prepare("SELECT assigned_agent_id AS id, SUM(effort_points) AS used FROM requests WHERE assigned_agent_id IS NOT NULL GROUP BY assigned_agent_id")
    .all() as unknown as { id: string; used: number }[];
  return agents.map((a) => {
    const u = used.find((x) => x.id === a.id)?.used ?? 0;
    return {
      ...a,
      skills: skills.filter((s) => s.agent_id === a.id).map((s) => s.skill as Skill),
      used: u,
      remaining: a.capacity - u,
    };
  });
}

export function createRequest(db: DatabaseSync, input: NewRequestInput): QueueRequest {
  db.exec("BEGIN IMMEDIATE");
  try {
    const { m } = db.prepare("SELECT COALESCE(MAX(seq),0) AS m FROM requests").get() as { m: number };
    const seq = m + 1;
    const id = `R${100 + seq}`;
    const createdAt = new Date().toISOString();
    db.prepare(
      "INSERT INTO requests (id,seq,title,priority,skill,effort_points,created_at) VALUES (?,?,?,?,?,?,?)"
    ).run(id, seq, input.title, input.priority, input.skill, input.effortPoints, createdAt);
    db.exec("COMMIT");
    return {
      id, ...input, createdAt, assignedAgentId: null, unassignedReason: null,
    };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function runAssignment(db: DatabaseSync): AssignSummary {
  db.exec("BEGIN IMMEDIATE");
  try {
    const summary = computeAssignments(listAgents(db), listRequests(db));
    const setA = db.prepare(
      "UPDATE requests SET assigned_agent_id=?, unassigned_reason=NULL WHERE id=? AND assigned_agent_id IS NULL"
    );
    const setU = db.prepare(
      "UPDATE requests SET unassigned_reason=? WHERE id=? AND assigned_agent_id IS NULL"
    );
    for (const a of summary.assigned) setA.run(a.agentId, a.requestId);
    for (const u of summary.unassigned) setU.run(u.reason, u.requestId);
    db.exec("COMMIT");
    return summary;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Agent, AssignSummary, QueueRequest } from "@/lib/types";

type AgentView = Agent & { used: number; remaining: number };
type Notice = { kind: "ok" | "err"; text: string } | null;

const REASON_LABEL: Record<string, string> = {
  no_matching_skill: "No agent has this skill",
  no_capacity: "No capable agent has enough capacity",
};
const PRIORITY_LABEL: Record<number, string> = { 1: "P1 High", 2: "P2 Medium", 3: "P3 Low" };

export default function Page() {
  const [requests, setRequests] = useState<QueueRequest[]>([]);
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [summary, setSummary] = useState<AssignSummary | null>(null);
  const [running, setRunning] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const [r, a] = await Promise.all([fetch("/api/requests"), fetch("/api/agents")]);
      if (!r.ok || !a.ok) throw new Error("Server returned an error");
      setRequests((await r.json()).requests);
      setAgents((await a.json()).agents);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const agentName = (id: string | null) => agents.find((a) => a.id === id)?.name ?? id;

  const visible = useMemo(
    () =>
      requests.filter(
        (r) =>
          (priorityFilter === "all" || String(r.priority) === priorityFilter) &&
          (assignFilter === "all" ||
            (assignFilter === "assigned" ? !!r.assignedAgentId : !r.assignedAgentId))
      ),
    [requests, priorityFilter, assignFilter]
  );

  async function runAssign() {
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/assign", { method: "POST" });
      if (!res.ok) throw new Error("Assignment failed");
      const s: AssignSummary = await res.json();
      setSummary(s);
      setNotice({
        kind: "ok",
        text: `Assigned ${s.assignedCount} request(s); ${s.unassignedCount} remain unassigned.`,
      });
      await load();
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Assignment failed" });
    } finally {
      setRunning(false);
    }
  }

  return (
    <main>
      <header className="top">
        <h1>Ops Queue</h1>
        <button className="primary" onClick={runAssign} disabled={running || loading}>
          {running ? "Running…" : "Run assignment"}
        </button>
      </header>

      <div aria-live="polite">
        {notice && <p className={`notice ${notice.kind}`}>{notice.text}</p>}
      </div>

      {summary && (
        <section className="card">
          <h2>Last run</h2>
          <p>
            <strong>{summary.assignedCount}</strong> assigned,{" "}
            <strong>{summary.unassignedCount}</strong> unassigned
            {summary.unassignedIds.length > 0 && <>: {summary.unassignedIds.join(", ")}</>}
          </p>
          {summary.unassigned.length > 0 && (
            <ul>
              {summary.unassigned.map((u) => (
                <li key={u.requestId}>
                  {u.requestId}: {REASON_LABEL[u.reason]} (<code>{u.reason}</code>)
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="agents">
        {agents.map((a) => (
          <div className="card agent" key={a.id}>
            <strong>{a.id} · {a.name}</strong>
            <span>{a.skills.join(", ")}</span>
            <span>{a.remaining}/{a.capacity} pts free</span>
          </div>
        ))}
      </section>

      <NewRequestForm onCreated={(id) => { setNotice({ kind: "ok", text: `Created ${id}.` }); load(); }} />

      <section>
        <div className="filters">
          <label>Priority
            <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="1">P1</option><option value="2">P2</option><option value="3">P3</option>
            </select>
          </label>
          <label>Assignment
            <select value={assignFilter} onChange={(e) => setAssignFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="assigned">Assigned</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </label>
          <span className="count">{visible.length} of {requests.length}</span>
        </div>

        {loading && <p>Loading…</p>}
        {loadError && (
          <p className="notice err">{loadError} <button onClick={load}>Retry</button></p>
        )}
        {!loading && !loadError && visible.length === 0 && <p>No requests match the filters.</p>}

        <ul className="queue">
          {visible.map((r) => (
            <li className="card req" key={r.id}>
              <div className="row1">
                <span className="id">{r.id}</span>
                <span className={`pill p${r.priority}`}>{PRIORITY_LABEL[r.priority]}</span>
                <span className="pill skill">{r.skill}</span>
                <span className="pill">{r.effortPoints} pt{r.effortPoints > 1 ? "s" : ""}</span>
              </div>
              <div className="title">{r.title}</div>
              <div className="state">
                {r.assignedAgentId ? (
                  <span className="ok">Assigned to {agentName(r.assignedAgentId)} ({r.assignedAgentId})</span>
                ) : r.unassignedReason ? (
                  <span className="bad">Unassigned: {REASON_LABEL[r.unassignedReason]}</span>
                ) : (
                  <span className="muted">Not yet processed</span>
                )}
                <time className="muted" dateTime={r.createdAt}>
                  {new Date(r.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC
                </time>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function NewRequestForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState(2);
  const [skill, setSkill] = useState("api");
  const [effort, setEffort] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, priority, skill, effortPoints: effort }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTitle("");
        onCreated(data.request.id);
      } else {
        setErrors(data.fields ?? { form: data.error ?? "Could not create request" });
      }
    } catch {
      setErrors({ form: "Network error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h2>Add request</h2>
      <label>Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        {errors.title && <small className="bad">{errors.title}</small>}
      </label>
      <div className="grid">
        <label>Priority
          <select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
            <option value={1}>1 (highest)</option><option value={2}>2</option><option value={3}>3</option>
          </select>
          {errors.priority && <small className="bad">{errors.priority}</small>}
        </label>
        <label>Skill
          <select value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option>api</option><option>ui</option><option>data</option><option>security</option>
          </select>
          {errors.skill && <small className="bad">{errors.skill}</small>}
        </label>
        <label>Effort (1-5)
          <input type="number" min={1} max={5} value={effort} onChange={(e) => setEffort(Number(e.target.value))} />
          {errors.effortPoints && <small className="bad">{errors.effortPoints}</small>}
        </label>
      </div>
      {errors.form && <p className="notice err">{errors.form}</p>}
      <button className="primary" disabled={busy}>{busy ? "Saving…" : "Add request"}</button>
    </form>
  );
}

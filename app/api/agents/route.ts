import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listAgents } from "@/lib/repo";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ agents: listAgents(getDb()) });
}

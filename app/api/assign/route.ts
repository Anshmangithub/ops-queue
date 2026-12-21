import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { runAssignment } from "@/lib/repo";

export const dynamic = "force-dynamic";

export function POST() {
  return NextResponse.json(runAssignment(getDb()));
}

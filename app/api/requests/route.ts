import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createRequest, listRequests } from "@/lib/repo";
import { validateNewRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ requests: listRequests(getDb()) });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
  const result = validateNewRequest(body);
  if (!result.ok)
    return NextResponse.json({ error: "Validation failed", fields: result.errors }, { status: 422 });
  return NextResponse.json({ request: createRequest(getDb(), result.value) }, { status: 201 });
}

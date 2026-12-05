import { NextResponse } from "next/server";
import { getMongoDatabase, isLocalMongoUri } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (process.env.KHELGRID_LOCAL_DATA === "1" && process.env.NODE_ENV !== "production") {
    return NextResponse.json({ ok: true, storage: "local-development", localOnly: true, demo: true }, { headers });
  }
  if (!process.env.MONGODB_URI) {
    if (process.env.NODE_ENV === "production") return NextResponse.json({ ok: false }, { status: 503, headers });
    return NextResponse.json({ ok: true, storage: "local-development", localOnly: true, demo: process.env.KHELGRID_LOCAL_DATA === "1" }, { headers });
  }
  try {
    await (await getMongoDatabase()).command({ ping: 1 });
    return NextResponse.json({ ok: true, storage: "mongodb", localOnly: isLocalMongoUri(process.env.MONGODB_URI) }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}

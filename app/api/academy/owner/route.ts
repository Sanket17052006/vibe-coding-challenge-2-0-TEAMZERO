import { NextResponse } from "next/server";
export async function PATCH() { return NextResponse.json({ error: "Ownership transfer is disabled. This academy has one authorised coach." }, { status: 403 }); }

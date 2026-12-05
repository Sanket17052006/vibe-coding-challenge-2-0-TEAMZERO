import { NextRequest, NextResponse } from "next/server";
import { canManageSport, requireRole } from "../../../lib/auth";
import { badRequest, errorResponse, readJsonBody } from "../../../lib/http";
import { mutateStore, recordAudit } from "../../../lib/store";
import { isSupportedSport } from "../../../lib/sports";
import type { Sport } from "../../../lib/sports";

export async function POST(request: NextRequest) {
  try {
    const actor = await requireRole("coach");
    const body = await readJsonBody(request);
    if (!body) return badRequest("Send player details as a JSON object.");
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const age = typeof body.age === "number" || typeof body.age === "string" ? Number(body.age) : NaN;
    const sportValues = Array.isArray(body.sports)
      ? [...new Set(body.sports.map((value: unknown) => String(value).trim()))]
      : [String(body.sport || "").trim()];
    if (!name || name.length > 60 || !Number.isInteger(age) || age < 5 || age > 50 || !sportValues.length || sportValues.some((sport) => !isSupportedSport(sport))) {
      return NextResponse.json({ error: "Enter a name, age from 5 to 50, and select at least one supported sport." }, { status: 400 });
    }
    const sports = sportValues as Sport[];
    if (sports.some((sport) => !canManageSport(actor, sport))) return NextResponse.json({ error: "You can only manage players in sports assigned to you." }, { status: 403 });

    const result = await mutateStore((state) => {
      const academy = state.academies.find((entry) => entry.id === actor.academyId);
      if (!academy) return { error: "This account is not linked to an academy.", status: 404 };
      if (!actor.isOwner && sports.some((sport) => !(academy.sports ?? []).includes(sport))) return { error: "Add the selected sports to this academy before creating the player.", status: 400 };
      if (actor.isOwner) {
        const added = sports.filter((sport) => !(academy.sports ?? []).includes(sport));
        if (added.length) {
          academy.sports = [...(academy.sports ?? []), ...added];
          recordAudit(state, actor.id, "academy.sports.updated", academy.id, { added: added.join(", ") });
        }
      }
      const next = Math.max(0, ...state.players.map((player) => Number(player.id.replace(/\D/g, "")) || 0)) + 1;
      const player = { id: `EX-${String(next).padStart(3, "0")}`, academyId: academy.id, name, age, sport: sports[0], sports, active: true, createdAt: new Date().toISOString() };
      state.players.push(player);
      recordAudit(state, actor.id, "player.created", player.id, { sports: sports.join(", "), age });
      return { player };
    });
    return "error" in result ? NextResponse.json({ error: result.error }, { status: result.status }) : NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

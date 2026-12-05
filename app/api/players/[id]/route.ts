import { NextRequest, NextResponse } from "next/server";
import { canManageSport, currentUser } from "../../../../lib/auth";
import { badRequest, errorResponse, readJsonBody } from "../../../../lib/http";
import { mutateStore, recordAudit } from "../../../../lib/store";
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try { const actor = await currentUser(); if (!actor) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 }); const { id } = await params; const body = await readJsonBody(request, actor.role === "player" && actor.playerId === id ? 512_000 : undefined); if (!body) return badRequest("Send player profile details as a JSON object.");
    const isActiveChange = typeof body.active === "boolean";
    const editableFields = ["name", "age", "photoDataUrl", "position", "heightCm", "weightKg", "bio"];
    const changedFields = editableFields.filter((field) => Object.prototype.hasOwnProperty.call(body, field));
    const isProfileChange = changedFields.length > 0;
    if (!isActiveChange && !isProfileChange) return badRequest("Send at least one profile field to update.");
    if (actor.role === "coach" && isProfileChange && changedFields.some((field) => field !== "bio")) return NextResponse.json({ error: "Coaches can add or update the About the player note. Players manage their own personal details." }, { status: 403 });
    if (actor.role !== "coach" && !(actor.role === "player" && actor.playerId === id)) return NextResponse.json({ error: "Only the player or an assigned Coach can update this profile." }, { status: 403 });
    if (actor.role === "player" && Object.prototype.hasOwnProperty.call(body, "bio")) return NextResponse.json({ error: "Only the Coach can add or update the About the player note." }, { status: 403 });
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    const age = body.age === undefined ? undefined : Number(body.age);
    const position = body.position === undefined ? undefined : String(body.position).trim();
    const bio = body.bio === undefined ? undefined : String(body.bio).trim();
    const heightCm = body.heightCm === undefined || body.heightCm === null || body.heightCm === "" ? null : Number(body.heightCm);
    const weightKg = body.weightKg === undefined || body.weightKg === null || body.weightKg === "" ? null : Number(body.weightKg);
    const photoDataUrl = body.photoDataUrl;
    if (name !== undefined && (!name || name.length > 60)) return badRequest("Player name must be between 1 and 60 characters.");
    if (body.age !== undefined && (!Number.isInteger(age) || age! < 5 || age! > 50)) return badRequest("Player age must be a whole number from 5 to 50.");
    if (position !== undefined && position.length > 60) return badRequest("Position or specialty must be 60 characters or fewer.");
    if (bio !== undefined && bio.length > 500) return badRequest("About the player must be 500 characters or fewer.");
    if (body.heightCm !== undefined && heightCm !== null && (!Number.isFinite(heightCm) || heightCm! < 80 || heightCm! > 250)) return badRequest("Height must be from 80 to 250 cm.");
    if (body.weightKg !== undefined && weightKg !== null && (!Number.isFinite(weightKg) || weightKg! < 20 || weightKg! > 250)) return badRequest("Weight must be from 20 to 250 kg.");
    if (photoDataUrl !== undefined && photoDataUrl !== null && (typeof photoDataUrl !== "string" || photoDataUrl.length > 500_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photoDataUrl))) return badRequest("Choose a JPEG, PNG, or WebP picture under 350 KB.");
    if (actor.role === "player" && isActiveChange) return NextResponse.json({ error: "Players cannot archive or restore their academy profile." }, { status: 403 });
    const player = await mutateStore((state) => { const item = state.players.find((p) => p.academyId === actor.academyId && p.id === id); if (!item) return null; if (actor.role === "coach" && !(item.sports ?? [item.sport]).every((sport) => canManageSport(actor, sport))) return { forbidden: true as const }; if (actor.role === "player" && item.userId !== actor.id) return { forbidden: true as const }; const academy = state.academies.find((entry) => entry.id === actor.academyId); if (body.active === true && !(item.sports ?? [item.sport]).some((sport) => (academy?.sports ?? []).includes(sport))) return { unavailable: true as const }; if (name !== undefined) item.name = name; if (body.age !== undefined) item.age = age!; if (Object.prototype.hasOwnProperty.call(body, "photoDataUrl")) { if (photoDataUrl === null) delete item.photoDataUrl; else item.photoDataUrl = photoDataUrl as string; } if (position !== undefined) { if (position) item.position = position; else delete item.position; } if (body.heightCm !== undefined) { if (heightCm === null) delete item.heightCm; else item.heightCm = heightCm!; } if (body.weightKg !== undefined) { if (weightKg === null) delete item.weightKg; else item.weightKg = weightKg!; } if (bio !== undefined) { if (bio) item.bio = bio; else delete item.bio; } if (isActiveChange) { const previous = item.active; item.active = body.active as boolean; if (previous !== item.active) recordAudit(state, actor.id, item.active ? "player.restored" : "player.archived", id, {}); } if (isProfileChange) recordAudit(state, actor.id, actor.role === "coach" ? "player.about.updated" : "player.profile.updated", id, actor.role === "coach" ? { bio: Boolean(item.bio) } : { name: item.name, age: item.age, position: item.position ?? null }); return { item }; });
    if (player && "forbidden" in player) return NextResponse.json({ error: "Only a Coach assigned to every sport on this player can archive or restore the whole player profile." }, { status: 403 });
    if (player && "unavailable" in player) return NextResponse.json({ error: "This player has no sport that the academy currently offers. Re-enable a sport before restoring the player." }, { status: 409 });
    return player ? NextResponse.json({ player: player.item }) : NextResponse.json({ error: "Player not found." }, { status: 404 });
  } catch (error) { return errorResponse(error); }
}

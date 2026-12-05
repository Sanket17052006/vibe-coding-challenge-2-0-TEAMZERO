import { NextRequest, NextResponse } from "next/server";
import { requireRole, canManageSport } from "../../../../lib/auth";
import { errorResponse, readJsonBody } from "../../../../lib/http";
import { canScoutSport } from "../../../../lib/privacy";
import { isScoutEligibleForSport } from "../../../../lib/domain/scouting/eligibility";
import { isReadyForSport } from "../../../../lib/readiness";
import { rateLimit } from "../../../../lib/rate-limit";
import { getStore } from "../../../../lib/store";
import { parseStatQuery, runStatQuery, StatQueryError } from "../../../../lib/domain/scouting/stat-query";

export async function POST(request: NextRequest) {
  try {
    const actor=await requireRole("coach","scout");
    const limited=await rateLimit(request,"stat-query",actor.id,30,60_000); if(limited)return limited;
    const body=await readJsonBody(request); if(!body||typeof body.query!=="string"||!body.query.trim()||body.query.length>200) return NextResponse.json({error:"Enter a statistical question of 1 to 200 characters."},{status:400});
    const parsed=parseStatQuery(body.query);
    const sports=(actor.role==="coach"?(["Cricket","Football"] as const).filter(s=>canManageSport(actor,s)):(["Cricket","Football"] as const));
    if(parsed.sport&&!sports.includes(parsed.sport)) return NextResponse.json({error:"You are not assigned to this sport."},{status:403});
    const store=await getStore(); const players=store.players.filter(p=>p.academyId===actor.academyId&&(actor.role==="coach"||(["Cricket","Football"] as const).some(sport=>canScoutSport(p,sport,store))));
    const scopedPlayers=actor.role==="scout"?players.map(player=>({...player,sports:(player.sports??[player.sport]).filter(sport=>canScoutSport(player,sport,store))})).filter(player=>player.sports.length):players;
    const matches=store.matches.filter(m=>m.academyId===actor.academyId&&sports.includes(m.sport));
    const sessions=store.sessions.filter(s=>s.academyId===actor.academyId&&sports.includes(s.sport));
    const readyPlayerSports=(actor.role==="scout"||parsed.ready)?players.flatMap(player=>sports.filter(sport=>(player.sports??[player.sport]).includes(sport)&&(actor.role==="scout"?isScoutEligibleForSport(player,sport,sessions,matches):isReadyForSport(player,sport,sessions,matches))).map(sport=>`${player.id}:${sport}`)):undefined;
    return NextResponse.json(runStatQuery({query:body.query,players:scopedPlayers,matches,sessions,sports:[...sports],...(readyPlayerSports?{readyPlayerSports}:{})}),{headers:{"Cache-Control":"private, no-store"}});
  } catch(error){return error instanceof StatQueryError ? NextResponse.json({error:error.message},{status:400}) : errorResponse(error);}
}

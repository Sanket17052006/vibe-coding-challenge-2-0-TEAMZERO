import test from "node:test";
import assert from "node:assert/strict";
import { isScoutEligibleForSport } from "../lib/domain/scouting/eligibility.ts";
import { canScoutSport } from "../lib/privacy.ts";
import { requireMatchAttendance } from "../lib/domain/match-attendance.ts";
import { sportStatsForPlayer } from "../lib/readiness.ts";
import { parseStatQuery } from "../lib/domain/scouting/stat-query.ts";
import { displayLabel } from "../lib/display-labels.ts";
import { encodeDomainStore,decodeDomainStore } from "../lib/mongo-domains.ts";

const player={id:"p",academyId:"a",name:"Same Name",age:20,sport:"Cricket",active:true};
const sessions=[1,2,3,4].map(n=>({id:"s"+n,academyId:"a",sport:"Cricket",date:"2026-01-0"+n,status:"closed",playerIds:["p"],attendance:[{playerId:"p",status:n===4?"Absent":"Present"}]}));
const matches=[1,2].map(n=>({id:"m"+n,academyId:"a",sport:"Cricket",date:"2026-01-0"+n,status:"played",scores:[{playerId:"p",value:10}]}));
test("summary Cricket appearances count and readiness uses the exact attendance ratio",()=>{
  assert.equal(sportStatsForPlayer(player,sessions,matches)[0].status,"Ready");
  assert.equal(canScoutSport(player,"Cricket",{sessions,matches}),true);
  assert.equal(canScoutSport({...player,age:17},"Cricket",{sessions,matches}),false);
  assert.equal(canScoutSport(player,"Football",{sessions,matches}),false);
  assert.equal(canScoutSport(player,"Cricket",{sessions:[...sessions,{...sessions[0],id:"extra",attendance:[{playerId:"p",status:"Absent"}]}],matches}),false);
});
test("advanced lineup attendance rejects missing, open and absent sessions",()=>{
  const match={academyId:"a",date:"2026-01-01",sport:"Cricket"};
  assert.throws(()=>requireMatchAttendance({sessions:[]},match,["p"]),/Close/);
  assert.throws(()=>requireMatchAttendance({sessions:[{...sessions[0],status:"open"}]},match,["p"]),/Close/);
  assert.throws(()=>requireMatchAttendance({sessions:[{...sessions[0],attendance:[{playerId:"p",status:"Absent"}]}]},match,["p"]),/Present/);
  assert.doesNotThrow(()=>requireMatchAttendance({sessions},match,["p"]));
});
test("Cricket query formats retain canonical registry casing",()=>{
  assert.equal(parseStatQuery("top 10 Cricket batters in T20").format,"T20");
  assert.equal(parseStatQuery("Cricket T10").format,"T10");
});
test("compound thresholds remain attached to their metric and ranges are retained",()=>{
  const parsed=parseStatQuery("Batters with at least 200 balls faced and strike rate above 120");
  assert.equal(parsed.conditions.length,2);
  assert.equal(parsed.conditions[0].metric,"ballsFaced");
  assert.equal(parsed.conditions[0].minimum,200);
  assert.equal(parsed.conditions[1].metric,"strikeRate");
  assert.equal(parsed.conditions[1].minimum,120);
  assert.equal(parsed.conditions[1].strictMinimum,true);
  const range=parseStatQuery("attendance between 75 and 90").conditions[0];
  assert.equal(range.minimum,75);
  assert.equal(range.maximum,90);
  assert.equal(displayLabel("spin_bolwer"),"Spin Bowler");
});
test("Mongo domain encoding preserves empty arrays and separates match event documents",()=>{
  const state={schemaVersion:3,players:[],matches:[{id:"m",cricket:{innings:[{id:"i",deliveries:[{id:"d",clientEventId:"client"}]}],corrections:[]},football:{events:[{id:"f",clientEventId:"client-f"}],corrections:[]}}]};
  const encoded=encodeDomainStore(state);
  assert.equal(encoded.get("cricketDeliveries").size,1);
  assert.equal(encoded.get("footballEvents").size,1);
  assert.equal(encoded.get("matches").get("m").value.cricket.innings,undefined);
  assert.deepEqual(decodeDomainStore(encoded),state);
});

test("Scout readiness requires registration in the requested sport",()=>{
  assert.equal(isScoutEligibleForSport({...player,sports:["Football"]},"Cricket",sessions,matches),false);
});

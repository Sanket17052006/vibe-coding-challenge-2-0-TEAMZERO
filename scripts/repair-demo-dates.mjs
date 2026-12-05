import { readFile, copyFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";

if(process.env.NODE_ENV==="production")throw Error("Local demo maintenance only.");
const file=path.resolve(".local-data/fictional-demo.json");
const state=JSON.parse(await readFile(file,"utf8"));
if(state.academies.length!==1||state.academies[0].id!=="academy-demo")throw Error("Expected an isolated demo academy.");
const today=new Date().toISOString().slice(0,10);
const generatedMatches=state.matches.filter(row=>row.id.startsWith("demo-event-"));
const generatedSessions=state.sessions.filter(row=>row.id.startsWith("demo-training-"));
const dates=[...generatedMatches.filter(row=>row.status==="played"),...generatedSessions.filter(row=>row.status==="closed")].map(row=>row.date);
const last=dates.sort().at(-1);
const shift=Math.max(0,Math.ceil((Date.parse(last)-Date.parse(today))/86400000)+14);
const userFuture=[...state.matches.filter(row=>!row.id.startsWith("demo-")&&row.status==="played"),...state.sessions.filter(row=>!row.id.startsWith("demo-")&&row.status==="closed")].filter(row=>row.date>today);
console.log(JSON.stringify({today,shiftDays:shift,userRecordsFlagged:userFuture.map(row=>row.id),generatedMatches:generatedMatches.length,generatedSessions:generatedSessions.length}));
if(!process.argv.includes("--apply")||!shift)process.exit(0);
await copyFile(file,file+"."+Date.now()+".date-repair.backup");
const moveDate=date=>new Date(Date.parse(date)-shift*86400000).toISOString().slice(0,10);
const moveStamp=value=>value&&new Date(Date.parse(value)-shift*86400000).toISOString();
for(const row of [...generatedMatches,...generatedSessions]){
  row.date=moveDate(row.date);
  row.createdAt=moveStamp(row.createdAt);
  if(row.closedAt)row.closedAt=moveStamp(row.closedAt);
}
// Upcoming fixtures remain scheduled and retain their dates. All player identities,
// source match events, results, account records and uploaded photos remain intact.
state.auditEvents.push({id:"demo-date-repair-"+Date.now(),academyId:"academy-demo",actorId:state.users.find(row=>row.role==="coach")?.id??"",action:"demo.dates.repaired",targetId:"academy-demo",details:{shiftDays:shift},createdAt:new Date().toISOString()});
await writeFile(file+".date-repair.tmp",JSON.stringify(state,null,2),{mode:0o600});
await rename(file+".date-repair.tmp",file);
console.log("Demo dates repaired with a backup.");

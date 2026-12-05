import { readFile, writeFile, mkdir } from "node:fs/promises";
import { MongoClient } from "mongodb";
import { encodeDomainStore,decodeDomainStore,createDomainIndexes,writeDomainDelta,readDomainSnapshot } from "../lib/mongo-domains.ts";
import { assertSingleAcademyState } from "../lib/domain/accounts.ts";
import { isLocalMongoUri } from "../lib/local-mongo.ts";
import assert from "node:assert/strict";

const args=process.argv.slice(2), sourceIndex=args.indexOf("--file");
const apply=args.includes("--apply");
let client,state,db;
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==="object"&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
try{
  if(sourceIndex>=0){
    if(apply)throw Error("File input is dry-run only. Use a local Mongo source for apply.");
    state=JSON.parse(await readFile(args[sourceIndex+1],"utf8"));
  }else{
    if(!isLocalMongoUri(process.env.MONGODB_URI))throw Error("Only a local Mongo replica set is allowed by this maintenance command.");
    client=new MongoClient(process.env.MONGODB_URI);await client.connect();
    db=client.db(process.env.MONGODB_DB||"excelrs");
    const source=await db.collection("appState").findOne({_id:"main"});
    if(!source&&!args.includes("--empty"))throw Error("No legacy appState found. Use --empty for an empty installation.");
    if(source&&args.includes("--empty"))throw Error("Empty initialisation is prohibited when legacy data exists.");
    state=source?.state??{schemaVersion:3,...Object.fromEntries(["academies","users","players","sessions","matches","trials","auditEvents","authTokens","invitations","cricketProfiles","footballProfiles","teams","seasons","teamMemberships","developmentAssessments","developmentGoals","scoutReports","scoutFavorites","trainingWorkloads","legacySportRecords"].map(key=>[key,[]]))};
  }
  assertSingleAcademyState(state);
  for(const key of ["academies","users","players","sessions","matches"])if(!Array.isArray(state[key]))throw Error("Missing collection "+key);
  const snapshot=encodeDomainStore(state),roundTrip=decodeDomainStore(structuredClone(snapshot));
  assert.equal(canonical(roundTrip),canonical(state),"Domain encoding changed the source data");
  console.log(JSON.stringify({dryRun:!apply,counts:Object.fromEntries([...snapshot].map(([key,rows])=>[key,rows.size])),reconciled:true}));
  if(apply){
    const marker=await db.collection("kg_layout").findOne({_id:"domains"});
    if(marker){console.log("Domain layout already active. No changes made.");process.exitCode=0;}
    else{
      await mkdir(".local-data",{recursive:true});
      await writeFile(".local-data/mongo-domain-backup-"+Date.now()+".json",JSON.stringify(state),{mode:0o600});
      await createDomainIndexes(db);
      const session=client.startSession();
      try{await session.withTransaction(async()=>{
        const legacy=await db.collection("appState").findOne({_id:"main"},{session});
        if(args.includes("--empty"))assert.equal(legacy,null,"Legacy state appeared during initialisation.");
        else assert.equal(canonical(legacy.state),canonical(state),"Legacy state changed during migration. Stop writers and retry.");
        await writeDomainDelta(db,await readDomainSnapshot(db,session),snapshot,session);
        assert.equal(canonical(decodeDomainStore(await readDomainSnapshot(db,session))),canonical(state));
        await db.collection("kg_layout").insertOne({_id:"domains",revision:0,migratedAt:new Date(),legacyPreserved:true},{session});
      });}finally{await session.endSession()}
      console.log("Migration committed. Original appState retained.");
    }
  }
}finally{await client?.close()}

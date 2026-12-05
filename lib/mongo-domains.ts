import { createHash } from "node:crypto";
import type { ClientSession, Db, MongoClient } from "mongodb";
import type { Store } from "./types.ts";

type RecordDocument = { _id:string; value:Record<string,any>; singleton?:string };
type Snapshot = Map<string,Map<string,RecordDocument>>;
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const collectionName=(key:string)=>"kg_"+key;

// Individual source events have their own documents. Match and innings records
// contain no unbounded delivery arrays in the Mongo representation.
export function encodeDomainStore(state:Store):Snapshot {
  const snapshot:Snapshot=new Map();
  const put=(collection:string,id:string,value:Record<string,any>)=>{
    if(!snapshot.has(collection))snapshot.set(collection,new Map());
    const records=snapshot.get(collection)!;
    if(records.has(id))throw Error("Duplicate record identity in "+collection);
    records.set(id,{_id:id,value,...(collection==="academies"&&!value.archivedAt?{singleton:"active-academy"}:{})});
  };
  for(const [key,value] of Object.entries(state)){
    if(!Array.isArray(value)){put("metadata",key,{value});continue;}
    if(!snapshot.has(key))snapshot.set(key,new Map());
    for(const original of value){
      const record:Record<string,any>=structuredClone(original);
      const id=typeof record.id==="string"?record.id:hash(record);
      if(key==="matches"){
        if(record.cricket){
          for(const innings of record.cricket.innings){
            for(const [order,event] of innings.deliveries.entries())put("cricketDeliveries",hash([id,innings.id,event.id]),{matchId:id,inningsId:innings.id,order,event});
            const {deliveries,...header}=innings;
            put("cricketInnings",hash([id,innings.id]),{matchId:id,order:record.cricket.innings.indexOf(innings),innings:header});
          }
          const {innings,corrections,...header}=record.cricket;
          for(const correction of corrections)put("cricketCorrections",hash([id,correction.id]),{matchId:id,correction});
          record.cricket=header;
        }
        if(record.football){
          const {events,corrections,...header}=record.football;
          for(const [order,event] of events.entries())put("footballEvents",hash([id,event.id]),{matchId:id,order,event});
          for(const correction of corrections)put("footballCorrections",hash([id,correction.id]),{matchId:id,correction});
          record.football=header;
        }
      }
      put(key,id,record);
    }
  }
  return snapshot;
}

export function decodeDomainStore(snapshot:Snapshot):Store {
  const state:Record<string,any>={};
  for(const [key,records] of snapshot){
    if(key==="metadata"){for(const [field,record] of records)state[field]=record.value.value;}
    else state[key]=[...records.values()].map(record=>record.value);
  }
  const child=(key:string,matchId:string)=>[...(snapshot.get(key)?.values()??[])].map(row=>row.value).filter(row=>row.matchId===matchId);
  for(const match of state.matches??[]){
    if(match.cricket){
      match.cricket.innings=child("cricketInnings",match.id).sort((a,b)=>a.order-b.order).map(row=>({...row.innings,deliveries:child("cricketDeliveries",match.id).filter(event=>event.inningsId===row.innings.id).sort((a,b)=>a.order-b.order).map(event=>event.event)}));
      match.cricket.corrections=child("cricketCorrections",match.id).map(row=>row.correction);
    }
    if(match.football){
      match.football.events=child("footballEvents",match.id).sort((a,b)=>a.order-b.order).map(row=>row.event);
      match.football.corrections=child("footballCorrections",match.id).map(row=>row.correction);
    }
  }
  for(const key of ["cricketInnings","cricketDeliveries","cricketCorrections","footballEvents","footballCorrections"])delete state[key];
  return state as Store;
}

const domainKeys=["metadata","academies","users","players","sessions","matches","trials","trialSquads","auditEvents","authTokens","invitations","cricketProfiles","footballProfiles","teams","seasons","teamMemberships","developmentAssessments","developmentGoals","scoutReports","scoutFavorites","trainingWorkloads","legacySportRecords","cricketInnings","cricketDeliveries","cricketCorrections","footballEvents","footballCorrections"];

export async function readDomainSnapshot(db:Db,session?:ClientSession):Promise<Snapshot>{
  const pairs=await Promise.all(domainKeys.map(async key=>[key,new Map((await db.collection<RecordDocument>(collectionName(key)).find({}, {session}).toArray()).map(row=>[row._id,row]))] as const));
  return new Map(pairs);
}

export async function writeDomainDelta(db:Db,before:Snapshot,after:Snapshot,session:ClientSession){
  for(const key of new Set([...before.keys(),...after.keys()])){
    const previous=before.get(key)??new Map(),current=after.get(key)??new Map();
    const operations:any[]=[];
    for(const [id,record] of current)if(!previous.has(id)||hash(previous.get(id))!==hash(record))operations.push({replaceOne:{filter:{_id:id},replacement:record,upsert:true}});
    for(const id of previous.keys())if(!current.has(id))operations.push({deleteOne:{filter:{_id:id}}});
    if(operations.length)await db.collection(collectionName(key)).bulkWrite(operations,{session});
  }
}

export async function createDomainIndexes(db:Db){
  for(const key of domainKeys)await db.collection(collectionName(key)).createIndex({"value.academyId":1});
  await db.collection("kg_users").createIndex({"value.username":1},{unique:true});
  await db.collection("kg_academies").createIndex({singleton:1},{unique:true,partialFilterExpression:{singleton:{$type:"string"}}});
  await db.collection("kg_users").createIndex({"value.role":1},{unique:true,partialFilterExpression:{"value.role":"coach","value.status":"active"}});
  await db.collection("kg_users").createIndex({"value.email":1},{unique:true,partialFilterExpression:{"value.email":{$type:"string"}}});
  await db.collection("kg_users").createIndex({"value.playerId":1},{unique:true,partialFilterExpression:{"value.playerId":{$type:"string"},"value.status":{$in:["active","pending"]}}});
  await db.collection("kg_matches").createIndex({"value.academyId":1,"value.date":-1,"value.sport":1});
  await db.collection("kg_sessions").createIndex({"value.academyId":1,"value.date":1,"value.sport":1},{unique:true});
  for(const key of ["cricketDeliveries","footballEvents"])await db.collection(collectionName(key)).createIndex({"value.matchId":1,"value.event.clientEventId":1},{unique:true});
  await db.collection("kg_authTokens").createIndex({"value.hash":1},{unique:true});
  await db.collection("kg_invitations").createIndex({"value.hash":1},{unique:true});
}

export async function domainTransaction<T>(client:MongoClient,db:Db,mutate:(store:Store)=>T|Promise<T>,validate:(store:Store)=>void){
  const session=client.startSession();
  let output!:T;
  try{
    await session.withTransaction(async()=>{
      // Serialise cross-collection invariants inside the transaction. The driver
      // retries write conflicts against the latest committed state.
      const marker=await db.collection("kg_layout").findOneAndUpdate({_id:"domains" as any},{$inc:{revision:1}},{session,returnDocument:"after"});
      if(!marker)throw Error("Run the reviewed Mongo domain migration before writing.");
      const before=await readDomainSnapshot(db,session);
      const state=decodeDomainStore(structuredClone(before));
      output=await mutate(state);
      validate(state);
      await writeDomainDelta(db,before,encodeDomainStore(state),session);
    });
    return output;
  }finally{await session.endSession()}
}

export async function consistentDomainRead(client:MongoClient,db:Db) {
  const session=client.startSession();
  try {
    let state!:Store;
    await session.withTransaction(async()=>{state=decodeDomainStore(await readDomainSnapshot(db,session));},{readConcern:{level:"snapshot"}});
    return state;
  } finally {await session.endSession()}
}

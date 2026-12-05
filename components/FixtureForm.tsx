"use client";
import { useEffect, useId, useState, type FormEvent } from "react";
import { fixtureFormats } from "../lib/domain/fixture-formats";
type Sport = keyof typeof fixtureFormats;
type Team = {id:string; name:string; active:boolean; sport:Sport};

export function FixtureForm({sports,defaultSport,date,opponents,busy,onSubmit}:{
  sports:Sport[]; defaultSport:Sport|"all"; date:string;
  opponents:{name:string;sport:Sport}[]; busy:boolean; onSubmit:(event:FormEvent<HTMLFormElement>)=>void;
}) {
  const [sport,setSport]=useState<Sport>(defaultSport!=="all"&&sports.includes(defaultSport)?defaultSport:sports[0]??"Cricket");
  const [teams,setTeams]=useState<Team[]>([]);
  const [teamError,setTeamError]=useState(false);
  const opponentId=useId();
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/teams",{signal:controller.signal,cache:"no-store"}).then(async response=>{
      if(!response.ok) throw Error("Could not load squads.");
      const data=await response.json();
      setTeams(data.teams);
    }).catch(()=>{if(!controller.signal.aborted)setTeamError(true)});
    return ()=>controller.abort();
  },[]);
  const previousOpponents=[...new Set(opponents.filter(row=>row.sport===sport).map(row=>row.name))].sort();
  return <form className="modal-form fixture-form" onSubmit={onSubmit}>
    <div className="form-row">
      <label>Sport<select name="sport" value={sport} onChange={event=>setSport(event.target.value as Sport)} required>{sports.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Format<select key={sport} name="format"><option value="">Choose during setup</option>{fixtureFormats[sport].map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label>
    </div>
    <div className="form-row">
      <label>Academy team<select key={sport} name="teamId"><option value="">Academy roster</option>{teams.filter(team=>team.active&&team.sport===sport).map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
      <label>Opponent<input key={sport} name="opponent" list={opponentId} placeholder="Choose or type a name" maxLength={80} required/><datalist id={opponentId}>{previousOpponents.map(name=><option key={name} value={name}/>)}</datalist></label>
    </div>
    {teamError&&<p role="status">Squads could not be loaded. You can schedule using the academy roster.</p>}
    <div className="form-row"><label>Date<input name="date" type="date" defaultValue={date} required/></label><label>Time (IST)<input name="time" type="time"/></label></div>
    <div className="form-row"><label>Venue<input name="venue" maxLength={100}/></label><label>Competition<input name="competition" maxLength={80}/></label></div>
    <p className="form-hint">Set lineups and detailed rules in the match centre after scheduling.</p>
    <button className="button button-accent modal-submit" disabled={busy||!sports.length}>{busy?"Scheduling…":"Schedule match"}</button>
  </form>;
}

"use client";
import { useState } from "react";
import type { CricketMatchState } from "../../lib/types";
import { enteredCrease } from "../../lib/domain/cricket/participation";

type Card = {inningsId:string;scorecard:{total:number;wickets:number;overs:string;batters:Record<string,{runs:number;balls:number;fours:number;sixes:number;out:boolean;dismissal?:string}>;bowlers:Record<string,{overs:string;legalBalls:number;conceded:number;wickets:number;wides:number;noBalls:number}>}};
export function InningsCards({cricket,cards}:{cricket:CricketMatchState;cards:Card[]}) {
  const [selected,setSelected]=useState("");
  const innings=cricket.innings.find(row=>row.id===selected)??cricket.innings.find(row=>row.battingSide==="home"&&row.started)??cricket.innings[0];
  const card=cards.find(row=>row.inningsId===innings.id)?.scorecard;
  if(!card)return <p>Scorecard unavailable.</p>;
  const batting=innings.battingSide==="home"?cricket.homeXI:cricket.awayXI;
  const bowling=innings.bowlingSide==="home"?cricket.homeXI:cricket.awayXI;
  return <section className="innings-cards">
    <nav className="match-tabs" aria-label="Innings">{cricket.innings.map((row,index)=><button key={row.id} type="button" aria-pressed={row.id===innings.id} className={row.id===innings.id?"selected":""} onClick={()=>setSelected(row.id)}>{row.battingSide==="home"?cricket.homeTeamName:cricket.awayTeamName} · Innings {index+1}</button>)}</nav>
    <h4>{innings.battingSide==="home"?cricket.homeTeamName:cricket.awayTeamName} {card.total}/{card.wickets} · {card.overs} overs</h4>
    <div className="cricket-scorecard-grid"><section><h4>Batting</h4><div className="table-wrap"><table><thead><tr>{["Batter","Dismissal","R","B","4s","6s","SR"].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{batting.map(player=>{const stats=card.batters[player.id];const batted=enteredCrease(innings,player.id);return <tr key={player.id}><td>{player.name}</td><td>{!batted?"Did not bat":stats?.out?stats.dismissal?.replaceAll("_"," "):"Not out"}</td><td>{batted?stats?.runs: "—"}</td><td>{batted?stats?.balls:"—"}</td><td>{stats?.fours??0}</td><td>{stats?.sixes??0}</td><td>{stats?.balls?(stats.runs*100/stats.balls).toFixed(1):"—"}</td></tr>})}</tbody></table></div></section>
    <section><h4>{innings.bowlingSide==="home"?cricket.homeTeamName:cricket.awayTeamName} bowling</h4><div className="table-wrap"><table><thead><tr>{["Bowler","O","R","W","Econ","Wd","Nb"].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{bowling.filter(player=>card.bowlers[player.id]).map(player=>{const stats=card.bowlers[player.id];return <tr key={player.id}><td>{player.name}</td><td>{stats.overs}</td><td>{stats.conceded}</td><td>{stats.wickets}</td><td>{stats.legalBalls?(stats.conceded*cricket.rules.ballsPerOver/stats.legalBalls).toFixed(2):"—"}</td><td>{stats.wides}</td><td>{stats.noBalls}</td></tr>})}</tbody></table></div></section></div>
  </section>;
}

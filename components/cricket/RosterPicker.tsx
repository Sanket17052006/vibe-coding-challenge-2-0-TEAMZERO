"use client";
type Player={id:string;name:string;photoDataUrl?:string;active:boolean;sport:string;sports?:string[]};
export function RosterPicker({players,selected,onChange,count}:{players:Player[];selected:string[];onChange:(ids:string[])=>void;count:number}){
  return <fieldset className="roster-picker"><legend>Academy lineup · {selected.length}/{count}</legend><p>Select players in batting order. Remove and reselect a player to change their place.</p><div>{players.filter(player=>player.active&&(player.sports??[player.sport]).includes("Cricket")).map(player=>{const index=selected.indexOf(player.id);return <label key={player.id}><input type="checkbox" checked={index>=0} disabled={index<0&&selected.length>=count} onChange={()=>onChange(index>=0?selected.filter(id=>id!==player.id):[...selected,player.id])}/>{player.photoDataUrl&&<img src={player.photoDataUrl} alt="" width="28" height="34"/>}<span>{player.name}<small>{player.id}{index>=0?` · Batting ${index+1}`:""}</small></span></label>})}</div></fieldset>;
}
export function OppositionSlots({count,value,onChange}:{count:number;value:string;onChange:(value:string)=>void}){
  const names=value.split(/\r?\n/);
  return <fieldset className="opposition-slots"><legend>Opposition · {count} players</legend>{Array.from({length:count},(_,index)=><label key={index}>Player {index+1}<input required maxLength={80} value={names[index]??""} onChange={event=>{const next=Array.from({length:count},(_,i)=>names[i]??"");next[index]=event.target.value;onChange(next.join("\n"))}}/></label>)}</fieldset>;
}

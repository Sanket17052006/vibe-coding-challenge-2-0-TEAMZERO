"use client";

import { useState } from "react";
import { todayInIndia } from "../lib/date-utils";

type Fixture = {
  id: string; date: string; sport: string; opponent: string; venue?: string;
  status: string; time?: string; competition?: string; teamName?: string; format?: string;
  cricket?: {phase?: string; rules?: {format?: string}};
  football?: {phase?: string; rules?: {format?: string}};
  result?: {academyScore: string; opponentScore: string};
};
const tabs = ["Today", "Upcoming", "Live", "Completed", "All"] as const;
const live = (m: Fixture) => m.cricket?.phase === "in_progress" || m.football?.phase === "live";
const formatOf = (m: Fixture) => m.cricket?.rules?.format ?? m.football?.rules?.format ?? m.format ?? "";
const dayLabel = (date: string) => new Intl.DateTimeFormat("en-IN", {dateStyle:"full", timeZone:"UTC"}).format(new Date(date));

export function MatchDirectory({matches, academy, onOpen, hidden}: {
  matches: Fixture[]; academy: string; onOpen: (id: string) => void; hidden: boolean;
}) {
  const [tab, setTab] = useState<typeof tabs[number]>("Upcoming");
  const [calendar, setCalendar] = useState(false);
  const [filters, setFilters] = useState({search:"", from:"", to:"", season:"", format:"", team:"", competition:""});
  const [limit, setLimit] = useState(16);
  const today = todayInIndia();
  const [month,setMonth]=useState(today.slice(0,7));
  const [calendarDate,setCalendarDate]=useState("");
  const update = (key: keyof typeof filters, value: string) => {setFilters(old=>({...old,[key]:value})); setLimit(16);};
  const rows = matches.filter(m=>{
    const active = live(m);
    return (tab==="All" || (tab==="Today" && m.date===today) || (tab==="Upcoming" && m.date>=today && !active && m.status==="scheduled") || (tab==="Live" && active) || (tab==="Completed" && m.status==="played"))
      && (!filters.from || m.date>=filters.from) && (!filters.to || m.date<=filters.to)
      && (!filters.season || m.date.startsWith(filters.season))
      && (!filters.format || formatOf(m)===filters.format)
      && (!filters.team || (m.teamName ?? academy)===filters.team)
      && (!filters.competition || m.competition===filters.competition)
      && [m.opponent,m.venue,m.teamName??academy,m.competition,m.sport].join(" ").toLowerCase().includes(filters.search.trim().toLowerCase());
  }).sort((a,b)=>tab==="Upcoming" ? a.date.localeCompare(b.date)||(a.time??"").localeCompare(b.time??"") : Number(live(b))-Number(live(a))||b.date.localeCompare(a.date));
  const groups = new Map<string, Fixture[]>();
  const shown=calendar?rows.filter(m=>calendarDate?m.date===calendarDate:m.date.startsWith(month)):rows;
  for(const match of shown.slice(0,limit)) groups.set(match.date,[...(groups.get(match.date)??[]),match]);
  const monthStart=new Date(`${month}-01T00:00:00Z`);
  const monthOffset=(monthStart.getUTCDay()+6)%7;
  const daysInMonth=new Date(Date.UTC(monthStart.getUTCFullYear(),monthStart.getUTCMonth()+1,0)).getUTCDate();
  const changeMonth=(offset:number)=>{
    setMonth(new Date(Date.UTC(monthStart.getUTCFullYear(),monthStart.getUTCMonth()+offset,1)).toISOString().slice(0,7));
    setCalendarDate("");setLimit(16);
  };
  const choices = (values: (string|undefined)[]) => [...new Set(values.filter((v):v is string=>Boolean(v)))].sort();
  const select = (label: string, key: "season"|"format"|"team"|"competition", values: string[]) => <label>{label}<select value={filters[key]} onChange={e=>update(key,e.target.value)}><option value="">All</option>{values.map(value=><option key={value}>{value}</option>)}</select></label>;
  return <section className="panel fixture-directory" hidden={hidden} aria-label="Match directory">
    <nav className="match-tabs" aria-label="Fixture status">{tabs.map(value=><button key={value} type="button" aria-pressed={value===tab} className={value===tab?"selected":""} onClick={()=>{setTab(value);setLimit(16)}}>{value}</button>)}<button type="button" aria-pressed={calendar} onClick={()=>setCalendar(!calendar)}>{calendar?"List view":"Calendar view"}</button></nav>
    <div className="fixture-filters">
      <label>Find a match<input type="search" value={filters.search} placeholder="Opponent or venue" onChange={e=>update("search",e.target.value)}/></label>
      <label>From<input type="date" value={filters.from} onChange={e=>update("from",e.target.value)}/></label>
      <label>To<input type="date" value={filters.to} min={filters.from||undefined} onChange={e=>update("to",e.target.value)}/></label>
      {select("Year","season",choices(matches.map(m=>m.date.slice(0,4))))}
      {select("Format","format",choices(matches.map(formatOf)))}
      {select("Team","team",choices(matches.map(m=>m.teamName??academy)))}
      {select("Competition","competition",choices(matches.map(m=>m.competition)))}
    </div>
    <p className="fixture-count" aria-live="polite">{rows.length} {rows.length===1?"match":"matches"}</p>
    {calendar&&<section className="fixture-calendar" aria-label="Monthly fixture calendar">
      <div className="quick-score-heading"><button type="button" className="button button-quiet" aria-label="Previous month" onClick={()=>changeMonth(-1)}>‹</button><strong>{new Intl.DateTimeFormat("en-IN",{month:"long",year:"numeric",timeZone:"UTC"}).format(monthStart)}</strong><button type="button" className="button button-quiet" aria-label="Next month" onClick={()=>changeMonth(1)}>›</button></div>
      <div className="fixture-calendar-grid">
        {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=><small key={day}>{day}</small>)}
        {Array.from({length:monthOffset},(_,index)=><span aria-hidden="true" key={`blank-${index}`}/>)}
        {Array.from({length:daysInMonth},(_,index)=>{
          const date=`${month}-${String(index+1).padStart(2,"0")}`;
          const count=rows.filter(row=>row.date===date).length;
          return <button type="button" key={date} aria-label={`${dayLabel(date)}, ${count} fixtures`} aria-pressed={date===calendarDate} onClick={()=>{setCalendarDate(date===calendarDate?"":date);setLimit(16)}}>{index+1}{count>0&&<small>{count}</small>}</button>;
        })}
      </div>
    </section>}
    <div className={calendar?"fixture-date-grid":""}>{[...groups].map(([date,fixtures])=><section key={date} className="fixture-group">
      <h3>{dayLabel(date)}</h3>
      {fixtures.map(m=><button type="button" className="fixture-open" key={m.id} onClick={()=>onOpen(m.id)}>
        <span className="fixture-crest" aria-hidden="true">{m.sport==="Cricket"?"CK":"FB"}</span>
        <span><strong>{m.teamName??academy} vs {m.opponent}</strong><small>{[m.sport,m.time,m.venue,m.competition,formatOf(m)].filter(Boolean).join(" · ")}</small></span>
        <span className="fixture-result">{m.result?`${m.result.academyScore} – ${m.result.opponentScore}`:live(m)?"Live":m.status==="played"?"Completed":"Scheduled"}</span>
      </button>)}
    </section>)}</div>
    {!shown.length&&<p className="empty-state">No matches for this view. Choose another status or date range.</p>}
    {limit<shown.length&&<button className="button button-quiet" type="button" onClick={()=>setLimit(n=>n+16)}>Show 16 more</button>}
  </section>;
}

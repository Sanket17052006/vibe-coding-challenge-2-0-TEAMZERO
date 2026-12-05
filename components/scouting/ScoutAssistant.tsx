"use client";

import { FormEvent, useState } from "react";

type Priority = "recoveries" | "duels" | "interceptions" | "tackles" | "passing" | "saves";
type Evidence = { key: Priority; label: string; value: number | null; median: number | null };
type Candidate = { playerId: string; name: string; position: string | null; appearances: number; minutes: number; rankScore: number | null; evidence: Evidence[]; strengths: string[]; developmentAreas: string[] };
type Result = { criteria: { position: string | null; priorities: Priority[]; explanation: string }; candidates: Candidate[]; excludedForInsufficientData: number; noComparableData: boolean; thresholds: { minimumAppearances: number; minimumMinutesForPer90: number; minimumDuelsForRate: number; minimumTacklesForRate: number; minimumPassesForRate: number }; source: string; method: string; playerCount: number };
type StatResult = { interpretation: { query: string; sport: string | null; metricName: string; descending: boolean; appliedConditions: string; minimum: number | null; strictMinimum: boolean; maximum: number | null; strictMaximum: boolean; season: string | null; format: string | null; from: string | null; to: string | null; position: string | null }; rows: { playerId: string; name: string; sport: string; position: string | null; portrait: string | null; value: number; sample: Record<string, number>; source?: string }[]; total: number; qualification: string; source: string };

export function ScoutAssistant({ onOpen }: { onOpen?: (playerId: string) => void }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [statResult, setStatResult] = useState<StatResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function search(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true); setError("");
    try {
      const endpoint=/\b(dm|cdm|defensive midfielder|cb|centre back|center back|goalkeeper|keeper|gk)\b/i.test(query)&&/duel|recover|tackle|intercept|save/i.test(query)?"/api/scouting/assist":"/api/scouting/query";
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || "Could not rank this player profile.");
      if(endpoint==="/api/scouting/assist"){setResult(value);setStatResult(null)}else{setStatResult(value);setResult(null)}
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not search these records."); }
    finally { setBusy(false); }
  }
  return <section className="panel scout-assistant">
    <div className="panel-heading"><div><div className="eyebrow">FOOTBALL · RECORDED MATCH EVENTS</div><h3>Scouting assistant</h3></div><span className="role-chip">EXPLAINABLE</span></div>
    <div className="scout-assistant-intro"><p>Search recorded match statistics and attendance, or compare Football role traits.</p><p><span>Example</span><b>DM, prioritize recoveries and duels</b></p></div>
    <form className="scout-assistant-search" onSubmit={search}><label htmlFor="scout-profile-query">PLAYER PROFILE</label><div><input id="scout-profile-query" maxLength={200} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="DM recoveries duels"/><button className="button button-accent" disabled={busy}>{busy ? "Comparing…" : "Compare players"}</button></div></form>
    <div className="stat-query-presets" aria-label="Statistical filters"><button type="button" onClick={()=>setQuery("Top 10 Cricket batters by strike rate")}>Cricket strike rate</button><button type="button" onClick={()=>setQuery("Cricket players with at least 500 runs")}>500+ career runs</button><button type="button" onClick={()=>setQuery("Football midfielders with passing accuracy above 85%")}>Midfield passing 85%+</button><button type="button" onClick={()=>setQuery("Top 10 Football players by goals")}>Football goals</button><button type="button" onClick={()=>setQuery("Top 10 coach-recorded player scores")}>Coach-entered scores</button><button type="button" onClick={()=>{setQuery("");setStatResult(null);setResult(null)}}>Reset</button></div>
    <div className="scout-assistant-examples"><button type="button" onClick={() => setQuery("DM recoveries duels")}>DM · recoveries + duels</button><button type="button" onClick={() => setQuery("CB interceptions tackles")}>CB · interceptions + tackles</button><button type="button" onClick={() => setQuery("goalkeeper saves")}>GK · saves</button></div>
    {error && <p className="auth-status auth-status-error" role="alert">{error}</p>}
    {statResult&&<div className="stat-query-results"><p><b>Interpreted:</b> {statResult.interpretation.sport??"Both sports"} · {statResult.interpretation.metricName} · {statResult.interpretation.descending ? "Highest first" : "Lowest first"}{statResult.interpretation.appliedConditions ? ` · ${statResult.interpretation.appliedConditions}` : ""}{statResult.interpretation.season?` · ${statResult.interpretation.season} season`:""}{statResult.interpretation.format?` · ${statResult.interpretation.format}`:""}{statResult.interpretation.position?` · ${statResult.interpretation.position}`:""}{statResult.interpretation.from?` · from ${statResult.interpretation.from}`:""}{statResult.interpretation.to?` · to ${statResult.interpretation.to}`:""}</p><p>{statResult.total} qualified results · {statResult.source}</p>{statResult.rows.length?<div className="table-wrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Sport</th><th>{statResult.interpretation.metricName}</th><th>Sample</th><th>Profile</th></tr></thead><tbody>{statResult.rows.map((row,index)=><tr key={`${row.playerId}-${row.sport}`}><td>{index+1}</td><td><span className="scorecard-person">{row.portrait&&<img src={row.portrait} alt=""/>}{row.name}</span></td><td>{row.sport} · {row.position??"Role unavailable"}</td><td><b>{row.value.toFixed(1)}</b>{row.source&&<small className="stat-row-source">{row.source}</small>}</td><td>{Object.entries(row.sample).map(([key,value])=>`${value} ${key}`).join(" · ")}</td><td>{onOpen&&<button className="row-more" onClick={()=>onOpen(row.playerId)}>Open</button>}</td></tr>)}</tbody></table></div>:<p>No players meet this interpretation and minimum sample.</p>}<small>{statResult.qualification}</small></div>}
    {result && <div className="scout-assistant-results"><div className="scout-assistant-summary"><div><b>{result.candidates.length}</b><span>role matches with completed events</span></div><p>{result.criteria.explanation} Cohort: {result.playerCount} active eligible players. Results compare recorded rates, not projected ability.</p></div>
      {result.noComparableData && <p className="scout-assistant-empty">The selected players do not have enough recorded events to compare these traits. Rates require at least {result.thresholds.minimumDuelsForRate} duels or {result.thresholds.minimumTacklesForRate} tackles; per-90 rates require {result.thresholds.minimumMinutesForPer90} minutes.</p>}
      {result.candidates.map((candidate, index) => <article className="scout-candidate" key={candidate.playerId}><div className="scout-candidate-top"><span className="scout-rank">{candidate.rankScore === null ? "—" : `#${index + 1}`}</span><div><b>{candidate.name}</b><small>{candidate.position || "Position not recorded"} · {candidate.appearances} completed match{candidate.appearances === 1 ? "" : "es"} · {candidate.minutes} minutes</small></div>{onOpen && <button type="button" className="row-more" onClick={() => onOpen(candidate.playerId)}>Open profile</button>}</div>
        <div className="scout-evidence-grid">{candidate.evidence.map((item) => { const unit = item.key === "recoveries" || item.key === "interceptions" ? " / 90" : item.key === "saves" ? " / match" : "%"; return <div key={item.key}><small>{item.label}</small><b>{item.value === null ? "Insufficient sample" : `${item.value.toFixed(1)}${unit}`}</b>{item.median !== null && <span>Peer median {item.median.toFixed(1)}{unit}</span>}</div>; })}</div>
        <div className="scout-analysis-columns"><div><b>Recorded strengths</b>{candidate.strengths.length ? candidate.strengths.map((line) => <p key={line}>{line}</p>) : <p>No requested trait is above the comparable-player median.</p>}</div><div><b>Development focus</b>{candidate.developmentAreas.length ? candidate.developmentAreas.map((line) => <p key={line}>{line}</p>) : <p>No requested trait is below the comparable-player median.</p>}</div></div>
      </article>)}
      {result.excludedForInsufficientData > 0 && <p className="form-hint">{result.excludedForInsufficientData} player{result.excludedForInsufficientData === 1 ? " has" : "s have"} no completed-match appearance yet and {result.candidates.length ? "were not ranked" : "cannot be compared"}.</p>}
      <small className="scout-assistant-provenance">Source: {result.source}. Method: {result.method}. Sample and denominator limits are shown above; this is a descriptive comparison, not a prediction or external AI output.</small>
    </div>}
  </section>;
}

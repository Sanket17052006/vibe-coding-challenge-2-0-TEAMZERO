"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { Sport } from "../../lib/sports";

type Card = { playerId: string; name: string; photo?: string; position: string; ready: boolean; average: number | null; scoredMatches: number; playedMatches: number | null; attendance?: number | null; unavailable?: string; performance?: { metrics: Record<string, number | null>; recent: { date: string; value: number; label: string }[] } };
type Squad = { id: string; sport: Sport; date: string; status: "draft" | "locked"; revision?: number; selected?: Card[]; candidates?: Card[]; manuallyAdjusted?: boolean; lockedAt?: string; included?: boolean; average?: number | null; scoredMatches?: number };
type Comparison = "average" | "playedMatches" | "attendance";

const labels: Record<Comparison, string> = { average: "Average match score", playedMatches: "Played matches", attendance: "Attendance (%)" };
const avg = (value: number | null | undefined) => value == null ? "No recorded score" : value.toFixed(2);

function SquadComparison({ players, coach }: { players: Card[]; coach: boolean }) {
  const [metric, setMetric] = useState<string>("average");
  const sportMetrics = [...new Set(players.flatMap(player => Object.keys(player.performance?.metrics ?? {})))].filter(key => players.some(player => player.performance?.metrics[key] != null));
  const selected = players.map(player => ({ ...player, value: metric in labels ? player[metric as Comparison] ?? null : player.performance?.metrics[metric] ?? null }));
  const maximum = metric === "attendance" || metric.endsWith("(%)") ? 100 : Math.max(0, ...selected.map(row => row.value ?? 0));
  return <section className="squad-comparison" aria-label="Squad comparison">
    <label>Compare selected players<select value={metric} onChange={event => setMetric(event.target.value)}>
      <option value="average">Average match score</option><option value="playedMatches">Played matches</option>{coach && <option value="attendance">Attendance</option>}{sportMetrics.map(key => <option key={key} value={key}>{key}</option>)}
    </select></label>
    <p className="form-hint">{labels[metric as Comparison] ?? metric} · baseline 0 · scale maximum {maximum.toLocaleString()}</p>
    <ul>{selected.map(player => <li key={player.playerId} title={`${player.name}: ${player.value ?? "Unavailable"} ${labels[metric as Comparison] ?? metric}`}>
      <span>{player.name}</span>
      {player.value !== null && <span className="squad-bar" aria-hidden="true"><span style={{ width: maximum ? `${player.value / maximum * 100}%` : "0%" }} /></span>}
      <strong>{player.value === null ? "Unavailable" : metric === "average" ? avg(player.value) : `${player.value}${metric === "attendance" || metric.endsWith("(%)") ? "%" : ""}`}</strong>
    </li>)}</ul>
  </section>;
}

export function TrialSquads({ role, sport, onProfile }: { role: "coach" | "scout" | "player"; sport: Sport | "all"; onProfile?: (id: string) => void }) {
  const [squads, setSquads] = useState<Squad[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Sport | "all">(sport);
  const [date, setDate] = useState("");
  const [activeId, setActiveId] = useState("");
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const [incoming, setIncoming] = useState("");
  const [locking, setLocking] = useState(false);
  const lockDialog = useRef<HTMLDialogElement>(null);
  const loading = useRef<AbortController | null>(null);
  const coach = role === "coach";

  async function load() {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    try {
      const response = await fetch("/api/trial-squads", { cache: "no-store", signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (!controller.signal.aborted) { setSquads(data.squads); setLoaded(true); }
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  }
  useEffect(() => {
    void load().catch(error => setError(error.message));
    return () => loading.current?.abort();
  }, []);
  useEffect(() => { setFilter(sport); }, [sport]);
  useEffect(() => {
    if (locking) lockDialog.current?.showModal();
    else lockDialog.current?.close();
  }, [locking]);

  async function save(body: Record<string, unknown>, message: string) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/trial-squads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setActiveId(data.id);
      if (body.action === "generate") { setFilter(body.sport as Sport); setDate(""); }
      setOutgoing(null);
      setIncoming("");
      setLocking(false);
      setNotice(message);
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save the squad."); }
    finally { setPending(false); }
  }
  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({ action: "generate", sport: fields.get("sport"), date: fields.get("date") }, "Draft squad ready for review.");
  }
  function resetSelection() {
    setActiveId("");
    setOutgoing(null);
    setIncoming("");
  }

  const visible = squads.filter(squad => (filter === "all" || squad.sport === filter) && (!date || squad.date === date));
  const squad = visible.find(item => item.id === activeId) ?? visible[0];
  const members = squad?.selected ?? [];
  const editable = coach && squad?.status === "draft";
  const full = members.length === 5;
  const candidates = squad?.candidates ?? [];
  const available = candidates.filter(player => !player.unavailable);
  const target = members.find(player => player.playerId === outgoing);

  return <section className="panel trial-squads">
    <header className="squad-header">
      <div><h2>{role === "player" ? "My Trial Results" : "Trial Squads"}</h2><p>{coach ? "Select up to five Ready players for a sport and trial date." : role === "scout" ? "Browse trial selections you are authorised to view." : "View your provisional and final results."}</p></div>
    </header>
    {coach && <details className="squad-generate">
      <summary>Generate a trial squad</summary>
      <form className="trial-squad-actions" onSubmit={generate}>
        <label>Sport<select key={filter} name="sport" defaultValue={filter === "all" ? "Cricket" : filter}><option>Cricket</option><option>Football</option></select></label>
        <label>Trial date<input name="date" type="date" required /></label>
        <button className="button button-accent" disabled={pending}>{pending ? "Saving…" : "Generate squad"}</button>
      </form>
      <p className="form-hint">Ready players need at least 75% attendance and two played matches. Selection uses average recorded match score, with missing scores ranked last.</p>
    </details>}
    <div className="trial-squad-actions squad-filters">
      <label>Filter by sport<select value={filter} onChange={event => { setFilter(event.target.value as Sport | "all"); resetSelection(); }}><option value="all">All sports</option><option>Cricket</option><option>Football</option></select></label>
      <label>Filter by trial date<input type="date" value={date} onChange={event => { setDate(event.target.value); resetSelection(); }} /></label>
      {date && <button type="button" className="button button-quiet" onClick={() => { setDate(""); resetSelection(); }}>Clear date</button>}
      {role !== "player" && visible.length > 0 && <label>Squad history<select value={squad.id} onChange={event => { resetSelection(); setActiveId(event.target.value); }}>{visible.map(item => <option key={item.id} value={item.id}>{item.date} · {item.sport} · {item.status === "locked" ? "Locked" : "Draft"}</option>)}</select></label>}
    </div>
    {error && !locking && <p role="alert">{error} <button type="button" className="button button-quiet" disabled={pending} onClick={() => { setError(""); void load().catch(error => setError(error.message)); }}>Refresh squads</button></p>}
    {notice && <p role="status">{notice}</p>}
    {!loaded && !error && <p role="status">Loading trial squads…</p>}
    {loaded && !visible.length && <p>No trial squads match these filters.</p>}
    {role === "player" && visible.map(item => <article className="trial-squad-card" key={item.id}>
      <h3>{item.sport} · <time dateTime={item.date}>{item.date}</time></h3>
      <p><strong>{item.included ? "IN" : "OUT"}</strong> · {item.status === "locked" ? "Final" : "Provisional"} · {avg(item.average)}{item.average != null && ` average match score across ${item.scoredMatches} matches`}</p>
    </article>)}
    {role !== "player" && squad && <article className="trial-squad-card">
      <div className="squad-header">
        <div><h3>{squad.sport} squad</h3><p><time dateTime={squad.date}>{squad.date}</time>{coach && squad.lockedAt && <> · Locked <time dateTime={squad.lockedAt}>{new Date(squad.lockedAt).toLocaleString("en-IN", {timeZone: "Asia/Kolkata"})}</time></>}</p></div>
        <div className="squad-badges"><strong data-status={squad.status}>{squad.status === "locked" ? "Locked" : "Draft"}</strong><span data-capacity={coach && !full ? "short" : undefined}>{coach ? `${full ? "Full squad" : "Short squad"} · ${members.length}/5` : `${members.length} visible of 5 slots`}</span></div>
      </div>
      {coach && <p className="form-hint">{squad.manuallyAdjusted ? "Manually adjusted" : "Automatically selected"}{editable ? ` · ${available.length} available replacement candidates` : " · Selection averages are frozen"}.</p>}
      <div className="squad-player-grid">{members.map((player, index) => <article className="squad-player" key={player.playerId}>
        <header>
          {player.photo ? <img src={player.photo} alt="" width="48" height="48" /> : <span aria-hidden="true" className="squad-avatar">{player.name.trim().slice(0, 2).toUpperCase()}</span>}
          <div><h4>{player.name}</h4><p>{squad.sport}{player.position && ` · ${player.position}`}</p></div>
        </header>
        <p className="squad-player-meta">{coach && `Slot ${index + 1} · `}{player.ready ? "Ready" : "No longer eligible"}</p>
        <dl><div><dt>Average match score</dt><dd>{avg(player.average)}</dd></div><div><dt>Scored matches</dt><dd>{player.scoredMatches}</dd></div>
          <div><dt>Played matches</dt><dd>{player.playedMatches ?? "Unavailable"}</dd></div>
          {coach && <div><dt>Attendance</dt><dd>{player.attendance == null ? "Unavailable" : `${player.attendance}%`}</dd></div>}
        </dl>
        {player.performance && <details className="squad-performance">
          <summary>Performance and recent form</summary>
          {Object.values(player.performance.metrics).some(value => value !== null) ? <dl>{Object.entries(player.performance.metrics).filter(([, value]) => value !== null).map(([label,value]) =>
            <div key={label}><dt>{label}</dt><dd>{Number(value).toLocaleString(undefined, {maximumFractionDigits: 2})}</dd></div>)}</dl> : <p>Detailed event statistics unavailable.</p>}
          {player.performance.recent.length > 0 && <ul aria-label="Recent recorded performances">{player.performance.recent.map((row,index) =>
            <li key={`${row.date}-${index}`}><time dateTime={row.date}>{row.date}</time><strong>{row.label} {row.value}</strong></li>)}</ul>}
        </details>}
        <div className="squad-card-actions">
          {onProfile && player.playedMatches !== null && <button type="button" className="button button-quiet" onClick={() => onProfile(player.playerId)}>View profile</button>}
          {editable && <button type="button" className="button button-quiet" disabled={pending} onClick={() => { setOutgoing(player.playerId); setIncoming(""); }}>Replace player</button>}
        </div>
      </article>)}</div>
      {!members.length && <p>No eligible selections to display.</p>}
      {members.length > 0 && <SquadComparison key={squad.id} players={members} coach={coach} />}
      {editable && <>
        <div className="squad-card-actions">
          {!full && <button type="button" className="button button-quiet" disabled={pending || !available.length} onClick={() => { setOutgoing(""); setIncoming(""); }}>Add player</button>}
          <button type="button" className="button button-accent" disabled={pending} onClick={() => setLocking(true)}>Lock squad</button>
        </div>
        {outgoing !== null && <form className="squad-replacement" onSubmit={event => {
          event.preventDefault();
          void save({ action: outgoing ? "replace" : "add", id: squad.id, revision: squad.revision, outgoingId: outgoing, incomingId: incoming }, outgoing ? "Player replaced." : "Player added.");
        }}>
          <h4>{target ? `Replace ${target.name}` : "Add an eligible player"}</h4>
          <label>Candidate<select required value={incoming} onChange={event => setIncoming(event.target.value)}><option value="">Choose a player</option>{candidates.map(player => <option key={player.playerId} value={player.playerId} disabled={!!player.unavailable}>{player.name} · {player.position || squad.sport} · {avg(player.average)}{player.unavailable ? ` · ${player.unavailable}` : ` · ${player.scoredMatches} scored`}</option>)}</select></label>
          {!available.length && <p>No unassigned Ready replacements for this date.</p>}
          <div className="squad-card-actions">
            <button className="button button-accent" disabled={pending || !incoming}>Save selection</button>
            {outgoing && <button type="button" className="button button-quiet" disabled={pending} onClick={() => void save({action:"remove", id:squad.id, revision:squad.revision, outgoingId:outgoing}, "Player removed.")}>Remove without replacement</button>}
            <button type="button" className="button button-quiet" disabled={pending} onClick={() => setOutgoing(null)}>Cancel</button>
          </div>
        </form>}
        <dialog ref={lockDialog} className="squad-lock" onCancel={event => { event.preventDefault(); if (!pending) setLocking(false); }} aria-labelledby="squad-lock-title">
          <h3 id="squad-lock-title">Lock this {squad.sport} squad?</h3>
          <p>{full ? "Full squad" : "Short squad"} · {members.length}/5 · {squad.date}</p>
          <p>Locking permanently freezes the members and their selection averages.</p>
          <ul>{members.map(player => <li key={player.playerId}>{player.name} · {avg(player.average)}</li>)}</ul>
          {error && <p role="alert">{error}</p>}
          <div className="squad-card-actions"><button type="button" className="button button-quiet" disabled={pending} onClick={() => setLocking(false)}>Cancel</button><button type="button" className="button button-accent" disabled={pending} onClick={() => void save({ action:"lock", id:squad.id, revision:squad.revision }, "Squad locked permanently.")}>{pending ? "Locking…" : "Lock permanently"}</button></div>
        </dialog>
      </>}
    </article>}
  </section>;
}

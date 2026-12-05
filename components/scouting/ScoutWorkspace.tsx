"use client";
import { useEffect, useState } from "react";
import { getPlayerSports } from "../../lib/player-display";

type Player = { id: string; name: string; sport: "Cricket" | "Football"; sports?: ("Cricket" | "Football")[] };
type Row = { id: string; playerId: string; sport: "Cricket" | "Football"; title?: string; notes?: string };
type Data = { favorites: Row[]; reports: Row[] };
type Trial = { id: string; playerId: string; sport: "Cricket" | "Football"; status: "active" | "withdrawn" };
export function ScoutWorkspace({ players, trials, sport, onSportChange }: { players: Player[]; trials: Trial[]; sport: "Cricket" | "Football"; onSportChange: (sport: "Cricket" | "Football") => void }) {
  const [playerId, setPlayerId] = useState(""); const [title, setTitle] = useState(""); const [notes, setNotes] = useState(""); const [data, setData] = useState<Data>({ favorites: [], reports: [] }); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const options = players.filter((player) => getPlayerSports(player).includes(sport)); const name = (id: string) => players.find((player) => player.id === id)?.name ?? "Player";
  async function refresh() { const response = await fetch("/api/scouting", { cache: "no-store" }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setData(result); }
  useEffect(() => { let current = true; fetch("/api/scouting", { cache: "no-store" }).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); if (current) setData(result); }).catch((error) => { if (current) setMessage(error.message); }); return () => { current = false; }; }, []);
  async function act(action: string, extra: Record<string, string> = {}) { setBusy(true); setMessage(""); try { const response = await fetch("/api/scouting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, playerId, sport, ...extra }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setTitle(""); setNotes(""); await refresh(); setMessage("Saved."); } catch (error) { setMessage(error instanceof Error ? error.message : "Request failed."); } finally { setBusy(false); } }
  const favorite = data.favorites.some((row) => row.playerId === playerId && row.sport === sport);
  const shortlist = new Map<string, { playerId: string; sport: "Cricket" | "Football"; saved: boolean; trial: boolean }>();
  for (const row of data.favorites) shortlist.set(`${row.playerId}:${row.sport}`, { playerId: row.playerId, sport: row.sport, saved: true, trial: false });
  for (const row of trials.filter((entry) => entry.status === "active")) {
    const key = `${row.playerId}:${row.sport}`; const existing = shortlist.get(key);
    shortlist.set(key, { playerId: row.playerId, sport: row.sport, saved: existing?.saved ?? false, trial: true });
  }
  const visibleShortlist = [...shortlist.values()].filter((row) => row.sport === sport);
  const visibleReports = data.reports.filter((row) => row.sport === sport);
  return <section className="panel scouting-workspace"><div className="panel-heading"><div><div className="eyebrow">SCOUT WORKSPACE · VERIFIED RECORDS</div><h3>Shortlist & reports</h3></div></div><div className="development-entry-grid"><label>SPORT<select value={sport} onChange={(event) => { onSportChange(event.target.value as typeof sport); setPlayerId(""); }}><option>Football</option><option>Cricket</option></select></label><label>READY {sport.toUpperCase()} PLAYER<select value={playerId} onChange={(event) => setPlayerId(event.target.value)}><option value="">Choose a Ready {sport} player</option>{options.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label></div>
    {playerId && <div className="scout-tools"><button className="button button-quiet" disabled={busy} onClick={() => void act(favorite ? "unfavorite" : "favorite")}>{favorite ? "Remove from shortlist" : "Add to shortlist"}</button><form onSubmit={(event) => { event.preventDefault(); void act("report", { title, notes }); }}><h4>Scouting report</h4><label>TITLE<input required minLength={3} maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} /></label><label>OBSERVATIONS<textarea required minLength={10} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label><button className="button button-accent" disabled={busy}>Save report</button></form></div>}
    <div className="development-record-list"><h4>{sport} shortlist</h4>{visibleShortlist.map((row) => <article key={`${row.playerId}:${row.sport}`}><b>{name(row.playerId)}</b><small>{row.sport}{row.trial ? " · active trial call" : ""}{row.saved ? " · saved player" : ""}</small></article>)}{!visibleShortlist.length && <p>No {sport} players shortlisted yet.</p>}<h4>{sport} reports</h4>{visibleReports.map((row) => <article key={row.id}><b>{name(row.playerId)} · {row.title}</b><small>{row.sport}</small><p>{row.notes}</p></article>)}{!visibleReports.length && <p>No {sport} scouting reports yet.</p>}</div>{message && <p role="status">{message}</p>}</section>;
}

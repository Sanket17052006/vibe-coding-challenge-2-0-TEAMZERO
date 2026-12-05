"use client";
import { displayLabel } from "../../lib/display-labels";

import { useEffect, useState } from "react";
import { getPlayerSports } from "../../lib/player-display";

type Player = { id: string; name: string; sport: "Cricket" | "Football"; sports?: ("Cricket" | "Football")[] };
type Analytics = {
  metrics: {
    appearances: number;
    legacyScore: { value: number; appearances: number; unit: string };
    minutes: { value: number };
    attack: { goals: number; assists: number; ownGoals: number; shots: number; shotsOnTarget: number; shotAccuracy: { value: number | null }; conversion: { value: number | null }; goalsPer90: { value: number | null } };
    passing: { attempts: number; completed: number; accuracy: { value: number | null } };
    defending: { tacklesAttempted: number; tacklesWon: number; interceptions: number; clearances: number; blocks: number; recoveries: number };
    goalkeeping: { saves: number };
    discipline: { yellowCards: number; redCards: number };
    recent: { matchId: string; date: string; opponent: string; format: string; source: "football-events" | "coach-entered-legacy"; score?: number; stats?: Record<string, number>; metrics?: { minutes: number; goals: number; assists: number } }[];
  };
  position: string | null;
  positionAvailability: string;
};

export function FootballCareerWorkspace({ players, role, selfPlayerId }: { players: Player[]; role: "coach" | "player" | "scout"; selfPlayerId?: string }) {
  const [playerId, setPlayerId] = useState(selfPlayerId ?? players.find((player) => getPlayerSports(player).includes("Football"))?.id ?? "");
  const [format, setFormat] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<Analytics | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => { const eligible = players.filter((player) => getPlayerSports(player).includes("Football")); if (playerId && !eligible.some((player) => player.id === playerId)) setPlayerId(selfPlayerId && eligible.some((player) => player.id === selfPlayerId) ? selfPlayerId : eligible[0]?.id ?? ""); }, [players, playerId, selfPlayerId]);

  useEffect(() => {
    let current = true;
    if (!playerId) { setData(null); setMessage(""); setLoading(false); return; }
    setLoading(true);
    const params = new URLSearchParams({ playerId, ...(format ? { format } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) });
    fetch(`/api/football/analytics?${params}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (current) { setData(result); setMessage(""); }
      })
      .catch((error) => { if (current) { setData(null); setMessage(error instanceof Error ? error.message : "Could not load Football records."); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [playerId, format, from, to]);

  const metrics = data?.metrics;
  const pct = (value: number | null | undefined) => value == null ? "Insufficient data" : `${value.toFixed(1)}%`;
  const hasMatches = (metrics?.appearances ?? 0) > 0;

  return <section className="panel football-career">
    <div className="panel-heading"><div><div className="eyebrow">FOOTBALL · EVENT-DERIVED HISTORY</div><h3>Career & recent form</h3></div></div>
    {!selfPlayerId && (role === "coach" || role === "scout") && <label>{role === "scout" ? "ELIGIBLE PLAYER" : "PLAYER"}<select value={playerId} onChange={(event) => setPlayerId(event.target.value)}><option value="">Choose Football player</option>{players.filter((player) => getPlayerSports(player).includes("Football")).map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>}
    <div className="development-filters"><label>FORMAT<select value={format} onChange={(event) => setFormat(event.target.value)}><option value="">All formats</option><option>11v11</option><option>9v9</option><option>7v7</option><option>5v5</option><option>custom</option></select></label><label>FROM<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>TO<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>
    {metrics && <>
      {hasMatches ? <div className="football-career-stats">
        <div><span>Appearances</span><b>{metrics.appearances}</b></div>
        <div><span>Minutes</span><b>{metrics.minutes.value}</b></div>
        <div><span>Recorded position</span><b>{displayLabel(data.position)}</b></div>
        <div><span>Event-recorded goals</span><b>{metrics.attack.goals}</b></div>
        {metrics.legacyScore.appearances > 0 && <div><span>Coach-recorded score · {metrics.legacyScore.appearances} matches</span><b>{metrics.legacyScore.value}</b></div>}
        <div><span>Assists</span><b>{metrics.attack.assists}</b></div>
        <div><span>Pass accuracy</span><b>{pct(metrics.passing.accuracy.value)}</b></div>
        <div><span>Shots on target</span><b>{pct(metrics.attack.shotAccuracy.value)}</b></div>
        <div><span>Tackles won</span><b>{metrics.defending.tacklesWon} / {metrics.defending.tacklesAttempted}</b></div>
        <div><span>Recorded saves</span><b>{metrics.goalkeeping.saves}</b></div>
      </div> : <div className="analytics-empty-state"><b>No completed Football matches yet</b><p>Career figures will appear here after match events are recorded and the fixture is completed.</p></div>}
      {hasMatches && <a className="button button-quiet football-career-export" href={`/api/reports?kind=player-performance&playerId=${encodeURIComponent(playerId)}&sport=Football`}>Export career CSV</a>}
      <h4>Recent completed matches</h4>
      {metrics.recent.length ? <div className="development-record-list">{metrics.recent.map((row) => <article key={row.matchId}><b>{row.opponent}</b><small>{row.date} · {row.format}{row.source === "coach-entered-legacy" ? ` · Coach-recorded score: ${row.score}${Object.entries(row.stats ?? {}).map(([key, value]) => ` · ${key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} ${value}`).join("")}` : ` · ${row.metrics?.minutes ?? 0} min · ${row.metrics?.goals ?? 0} goals · ${row.metrics?.assists ?? 0} assists`}</small></article>)}</div> : <p className="analytics-empty-note">No completed Football matches match these filters.</p>}
    </>}
    {loading && <p className="analytics-empty-note" role="status">Loading player records from the academy database…</p>}
    {!playerId && (role === "coach" || role === "scout") && <p className="analytics-empty-note">Select a player to view verified match history.</p>}
    {message && <p className="auth-status" role="status">{message}</p>}
  </section>;
}

"use client";

import { useEffect, useState } from "react";
import { getPlayerSports } from "../../lib/player-display";

type Metric = { value: number | null; unit: string; availability: string };
type RecentInnings = {
  matchId: string;
  inningsId: string;
  date: string;
  opponent: string;
  format: string;
  innings: string;
  batting: { runs: number; balls: number; dismissal: string } | null;
  bowling: { overs: string; conceded: number; wickets: number } | null;
};
type LegacyScore = { matchId: string; date: string; opponent: string; score: number; rating?: number; stats: Record<string, number> };
type Result = {
  seasons?: { id: string; name: string }[];
  metrics: {
    batting: { innings: number; runs: Metric; average: Metric; strikeRate: Metric; ballsFaced: Metric; fours: Metric; sixes: Metric; notOuts: Metric };
    bowling: { wickets: Metric; average: Metric; economy: Metric; strikeRate: Metric };
    fielding: { catches: Metric; runOuts: Metric; stumpings: Metric };
    wicketkeeping: { catches: Metric; stumpings: Metric };
    recent: RecentInnings[];
    legacy: LegacyScore[];
  };
};

export function CricketAnalytics({ players, selfOnly = false }: { players: { id: string; name: string; sport: string; sports?: string[] }[]; selfOnly?: boolean }) {
  const eligible = players.filter((player) => getPlayerSports(player).includes("Cricket"));
  const [playerId, setPlayerId] = useState(eligible[0]?.id ?? "");
  const [format, setFormat] = useState("");
  const [seasonId, setSeasonId] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  useEffect(() => { if (playerId && !eligible.some((player) => player.id === playerId)) setPlayerId(eligible[0]?.id ?? ""); }, [eligible, playerId]);

  useEffect(() => {
    if (!playerId) { setResult(null); return; }
    let active = true;
    const query = new URLSearchParams({ playerId, ...(format ? { format } : {}), ...(seasonId ? { seasonId } : {}) });
    fetch(`/api/cricket/analytics?${query}`, { cache: "no-store" })
      .then(async (response) => {
        const value = await response.json();
        if (!response.ok) throw new Error(value.error ?? "Unable to load Cricket analytics.");
        return value as Result;
      })
      .then((value) => { if (active) { setResult(value); setError(""); } })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load Cricket analytics."); });
    return () => { active = false; };
  }, [playerId, format, seasonId]);

  const show = (metric?: Metric) => metric?.value == null ? "—" : Number(metric.value.toFixed(2)).toString();
  const recent = result?.metrics.recent ?? [];
  const legacy = result?.metrics.legacy ?? [];
  const metrics = result?.metrics;

  return <section className="panel cricket-analytics">
    <div className="panel-heading">
      <div><div className="eyebrow">RECORDED MATCH DATA</div><h3>Cricket performance</h3></div>
      <div className="cricket-analytics-filters">
        {!selfOnly && <select aria-label="Player analytics" value={playerId} onChange={(event) => setPlayerId(event.target.value)}><option value="">Choose Cricket player</option>{eligible.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select>}
        <select aria-label="Cricket season filter" value={seasonId} onChange={(event) => setSeasonId(event.target.value)}><option value="">All seasons</option>{(result?.seasons ?? []).map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}</select>
        <select aria-label="Cricket format filter" value={format} onChange={(event) => setFormat(event.target.value)}><option value="">All formats</option><option value="T10">T10</option><option value="T20">T20</option><option value="one_day">One-day</option><option value="multi_day">Multi-day</option><option value="custom">Custom</option></select>
      </div>
    </div>
    {metrics && <>
      {recent.length ? <>
        <div className="cricket-metric-grid">{[["Innings", String(metrics.batting.innings)], ["Runs", show(metrics.batting.runs)], ["Batting average", show(metrics.batting.average)], ["Strike rate", show(metrics.batting.strikeRate)], ["Wickets", show(metrics.bowling.wickets)], ["Catches", show(metrics.fielding.catches)], ["Run outs", show(metrics.fielding.runOuts)], ["Stumpings", show(metrics.fielding.stumpings)], ["Keeper catches", show(metrics.wicketkeeping.catches)], ["Economy", show(metrics.bowling.economy)], ["Bowling average", show(metrics.bowling.average)], ["Not outs", show(metrics.batting.notOuts)]].map(([label, value]) => <div className="cricket-metric" key={label}><small>{label}</small><b>{value}</b></div>)}</div>
        <h4>Recent innings and spells · ball-by-ball records</h4>
        <div className="cricket-recent-list">{recent.map((row) => <article key={`${row.matchId}-${row.inningsId}`}><span>{row.date} · vs {row.opponent} · {row.format}</span><b>{row.innings}</b><small>{row.batting ? `${row.batting.runs} (${row.batting.balls}) · ${row.batting.dismissal}` : "No batting entry"}{row.bowling ? ` · ${row.bowling.wickets}/${row.bowling.conceded} (${row.bowling.overs})` : ""}</small></article>)}</div>
      </> : <div className="analytics-empty-state"><b>No ball-by-ball Cricket data for these filters</b><p>Detailed innings metrics appear when deliveries are recorded. Coach-entered match scores are listed separately when available.</p></div>}
      {legacy.length > 0 && <><h4>Coach-entered score sheets</h4><div className="cricket-recent-list">{legacy.map((row) => <article key={row.matchId}><span>{row.date} · vs {row.opponent} · coach-entered</span><b>{row.stats.runs ?? row.score} runs</b><small>{Object.entries(row.stats).filter(([key]) => key !== "runs").map(([key, value]) => `${key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} ${value}`).join(" · ")}{row.rating == null ? "" : `${Object.keys(row.stats).some((key) => key !== "runs") ? " · " : ""}Coach rating ${row.rating}/10`}</small></article>)}</div></>}
    </>}
    {!metrics && <p className="analytics-empty-note">{error || (playerId ? "Loading Cricket match data…" : "Choose a player to inspect derived career metrics.")}</p>}
  </section>;
}

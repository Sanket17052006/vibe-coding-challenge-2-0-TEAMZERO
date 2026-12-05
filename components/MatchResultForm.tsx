"use client";

import { useState } from "react";
import { getMatchSummaryStatFields } from "../lib/sports";

export type PlayerMatchScore = {
  playerId: string;
  value: number;
  rating?: number;
  stats?: Record<string, number>;
};

export type MatchResult = {
  academyScore: string;
  opponentScore: string;
  outcome: "win" | "loss" | "draw" | "no-contest";
  detail?: string;
};

type Match = { id: string; date: string; sport: "Cricket" | "Football"; opponent: string };
type Player = { id: string; name: string };
type Draft = { value: string; rating: string; stats: Record<string, string> };

const emptyDraft = (): Draft => ({ value: "", rating: "", stats: {} });

export function MatchResultForm({
  match,
  players,
  busy,
  onSave,
}: {
  match: Match;
  players: Player[];
  busy: boolean;
  onSave: (match: Match, scores: PlayerMatchScore[], result: MatchResult) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [academyScore, setAcademyScore] = useState("");
  const [opponentScore, setOpponentScore] = useState("");
  const [outcome, setOutcome] = useState<MatchResult["outcome"]>("win");
  const [detail, setDetail] = useState("");
  const stats = getMatchSummaryStatFields(match.sport);
  const scores = Object.entries(drafts)
    .filter(([, draft]) => draft.value !== "" || Object.values(draft.stats).some((value) => value !== ""))
    .map(([playerId, draft]) => ({
      playerId,
      value: Number(draft.value || 0),
      ...(draft.rating !== "" ? { rating: Number(draft.rating) } : {}),
      ...(Object.values(draft.stats).some((value) => value !== "")
        ? { stats: Object.fromEntries(Object.entries(draft.stats).filter(([, value]) => value !== "").map(([key, value]) => [key, Number(value)])) }
        : {}),
    }));

  function update(playerId: string, change: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [playerId]: { ...emptyDraft(), ...current[playerId], ...change } }));
  }

  return (
    <div className="score-sheet match-result-form">
      <div className="eyebrow">COACH-ENTERED MATCH RECORD</div>
      <h3>Final score & player stats</h3>
      <p className="form-hint">
        Enter the final team scores and summary stats for players who played. Only active {match.sport} players marked Present
        at the closed {match.date} session are listed. Leave a player’s row blank if they did not play. Player score means runs in Cricket and goals in Football.
      </p>
      <div className="result-entry">
        <label>ACADEMY FINAL SCORE
          <input required value={academyScore} maxLength={30} placeholder={match.sport === "Cricket" ? "167/8" : "2"} onChange={(event) => setAcademyScore(event.target.value)} />
        </label>
        <label>OPPONENT FINAL SCORE
          <input required value={opponentScore} maxLength={30} placeholder={match.sport === "Cricket" ? "162/10" : "1"} onChange={(event) => setOpponentScore(event.target.value)} />
        </label>
        <label>OFFICIAL OUTCOME
          <select value={outcome} onChange={(event) => setOutcome(event.target.value as MatchResult["outcome"])}>
            <option value="win">Academy won</option><option value="loss">Academy lost</option>
            <option value="draw">Draw</option><option value="no-contest">No contest</option>
          </select>
        </label>
        <label>RESULT DETAIL · OPTIONAL
          <input value={detail} maxLength={100} placeholder="Won by 5 runs" onChange={(event) => setDetail(event.target.value)} />
        </label>
      </div>
      {players.length ? players.map((player) => {
        const draft = drafts[player.id] ?? emptyDraft();
        return (
          <div className="score-row score-entry" key={player.id}>
            <span>{player.name}</span>
            <label><small>{match.sport === "Cricket" ? "RUNS" : "GOALS"}</small>
              <input type="number" min="0" max="100000" step="1" placeholder="0" value={draft.value} onChange={(event) => update(player.id, { value: event.target.value })} />
            </label>
            {stats.map((field) => <label key={field.key}><small>{field.label.toUpperCase()}</small>
              <input type="number" min="0" max="100000" step="1" placeholder="0" value={draft.stats[field.key] ?? ""} onChange={(event) => update(player.id, { stats: { ...draft.stats, [field.key]: event.target.value } })} />
            </label>)}
            <label><small>COACH RATING / 10 · OPTIONAL</small>
              <input type="number" min="1" max="10" step="0.5" placeholder="—" value={draft.rating} onChange={(event) => update(player.id, { rating: event.target.value })} />
            </label>
          </div>
        );
      }) : <p className="form-hint">Close the matching {match.date} {match.sport} session and mark at least one eligible player Present before recording this match.</p>}
      <button className="button button-accent" disabled={busy || !players.length || !scores.length || !academyScore.trim() || !opponentScore.trim()} onClick={() => onSave(match, scores, { academyScore: academyScore.trim(), opponentScore: opponentScore.trim(), outcome, detail: detail.trim() })}>
        {busy ? "Saving…" : "Save result & mark played"}
      </button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { SPORTS } from "../../lib/sports";

type SportProfile = Record<string, unknown>;
type ProfileEntry = { sport: string; profile: SportProfile };

const positionLabels: Record<string, string> = {
  GK: "Goalkeeper", CB: "Centre-back", LB: "Left-back", RB: "Right-back",
  LWB: "Left wing-back", RWB: "Right wing-back", CDM: "Defensive midfielder",
  CM: "Central midfielder", CAM: "Attacking midfielder", LM: "Left midfielder",
  RM: "Right midfielder", LW: "Left winger", RW: "Right winger",
  CF: "Centre forward", ST: "Striker",
};
const cricketRoles: Record<string, string> = {
  batter: "Batter", bowler: "Bowler", all_rounder: "All-rounder", wicketkeeper: "Wicketkeeper",
};
const formatLabels: Record<string, string> = {
  T10: "T10", T20: "T20", one_day: "One-day", multi_day: "Multi-day",
  custom: "Custom", "11v11": "11 a side", "9v9": "9 a side", "7v7": "7 a side", "5v5": "5 a side",
};
const readable = (value: unknown, labels: Record<string, string> = {}) =>
  typeof value === "string" ? labels[value] ?? value.replaceAll("_", " ") : "";
const list = (value: unknown, labels: Record<string, string> = {}) =>
  Array.isArray(value) ? value.map((entry) => readable(entry, labels)).filter(Boolean).join(", ") : "";

function factsFor(sport: string, profile: SportProfile): [string, string][] {
  const facts: [string, unknown][] = sport === "Cricket" ? [
    ["Primary role", readable(profile.primaryRole, cricketRoles)],
    ["Other roles", list(profile.secondaryRoles, cricketRoles)],
    ["Batting hand", readable(profile.battingHand)],
    ["Batting order", list(profile.battingPreferences)],
    ["Bowling arm", readable(profile.bowlingArm)],
    ["Bowling style", readable(profile.bowlingStyle)],
    ["Wicketkeeping", typeof profile.wicketkeeper === "boolean" ? (profile.wicketkeeper ? "Yes" : "No") : ""],
    ["Formats", list(profile.preferredFormats, formatLabels)],
    ["Jersey number", profile.jerseyNumber],
    ["Experience", typeof profile.experienceYears === "number" ? `${profile.experienceYears} years` : ""],
  ] : [
    ["Primary position", `${readable(profile.primaryPosition, positionLabels)}${profile.primaryPosition ? ` (${profile.primaryPosition})` : ""}`],
    ["Other positions", list(profile.secondaryPositions, positionLabels)],
    ["Preferred foot", readable(profile.preferredFoot)],
    ["Formats", list(profile.preferredFormats, formatLabels)],
    ["Goalkeeping capability", typeof profile.goalkeeper === "boolean" ? (profile.goalkeeper ? "Yes" : "No") : ""],
    ["Jersey number", profile.jerseyNumber],
    ["Experience", typeof profile.experienceYears === "number" ? `${profile.experienceYears} years` : ""],
  ];
  return facts
    .filter(([, value]) => value !== undefined && value !== "" && value !== "unknown" && value !== "not_applicable")
    .map(([label, value]) => [label, String(value)]);
}

export function PlayerSportProfileViewer({ playerId, playerSports }: { playerId: string; playerSports: string[] }) {
  const [entries, setEntries] = useState<ProfileEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const sports = playerSports.filter((sport) => SPORTS.includes(sport as typeof SPORTS[number]));
    Promise.all(sports.map(async (sport) => {
      const response = await fetch(`/api/players/${encodeURIComponent(playerId)}/profiles/${sport.toLowerCase()}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Could not load the ${sport} profile.`);
      return data.profile ? { sport, profile: data.profile as SportProfile } : null;
    })).then((loaded) => {
      if (alive) { setEntries(loaded.filter((entry): entry is ProfileEntry => entry !== null)); setError(""); }
    }).catch((reason) => {
      if (alive) setError(reason instanceof Error ? reason.message : "Could not load the player’s sport profile.");
    });
    return () => { alive = false; };
  }, [playerId, playerSports.join("|")]);

  if (error) return <p className="auth-status" role="status">{error}</p>;
  if (!entries.length) return null;

  return <section className="profile-panel saved-sport-profiles" aria-label="Coach-recorded sport profiles">
    <h3>Sport profile details</h3>
    <p className="form-hint">Details recorded by the Coach. This profile is view-only.</p>
    <div className="saved-sport-profile-grid">
      {entries.map(({ sport, profile }) => <article className="saved-sport-profile" key={sport}>
        <h4>{sport}</h4>
        <dl>{factsFor(sport, profile).map(([label, value]) => <div key={label as string}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl>
      </article>)}
    </div>
  </section>;
}

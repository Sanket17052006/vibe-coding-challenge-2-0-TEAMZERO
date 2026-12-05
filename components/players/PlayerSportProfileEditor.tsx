"use client";
import { useEffect, useState } from "react";
import { SPORTS } from "../../lib/sports";

type SportProfile = Record<string, unknown>;
type Choice = { value: string; label: string };

function ChoiceGroup({ label, options, values, onChange }: { label: string; options: Choice[]; values: string[]; onChange: (values: string[]) => void }) {
  function toggle(value: string) {
    onChange(values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value]);
  }

  return <fieldset className="profile-choice-group">
    <legend>{label}</legend>
    <div className="profile-choice-options">
      {options.map((option) => <button key={option.value} type="button" className={`profile-choice ${values.includes(option.value) ? "selected" : ""}`} aria-pressed={values.includes(option.value)} onClick={() => toggle(option.value)}>{option.label}</button>)}
    </div>
    <small>Choose any that apply.</small>
  </fieldset>;
}

const defaults: Record<string, SportProfile> = {
  Cricket: { primaryRole: "batter", secondaryRoles: [], battingHand: "unknown", battingPreferences: [], bowlingArm: "unknown", wicketkeeper: false, preferredFormats: [] },
  Football: { primaryPosition: "CM", secondaryPositions: [], preferredFoot: "unknown", goalkeeper: false, preferredFormats: [] },
};

export function PlayerSportProfileEditor({ playerId, playerSports }: { playerId: string; playerSports: string[] }) {
  const [profiles, setProfiles] = useState<Record<string, SportProfile | null>>({});
  const [drafts, setDrafts] = useState<Record<string, SportProfile>>({});
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all(playerSports.filter((sport) => SPORTS.includes(sport as typeof SPORTS[number])).map(async (sport) => {
      const response = await fetch(`/api/players/${encodeURIComponent(playerId)}/profiles/${sport.toLowerCase()}`, { cache: "no-store" });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not load sport profiles.");
      return [sport, data.profile as SportProfile | null] as const;
    })).then((loaded) => { if (alive) { const next = Object.fromEntries(loaded); setProfiles(next); setDrafts(Object.fromEntries(loaded.map(([sport, profile]) => [sport, profile ?? defaults[sport]]))); } }).catch((error) => { if (alive) setMessage(error instanceof Error ? error.message : "Could not load sport profiles."); });
    return () => { alive = false; };
  }, [playerId, playerSports.join("|")]);
  const update = (sport: string, key: string, value: unknown) => setDrafts((current) => ({ ...current, [sport]: { ...current[sport], [key]: value } }));
  async function save(sport: string) {
    setBusy(true); setMessage("");
    try { const response = await fetch(`/api/players/${encodeURIComponent(playerId)}/profiles/${sport.toLowerCase()}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(drafts[sport]) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not save profile."); setProfiles((current) => ({ ...current, [sport]: data.profile })); setDrafts((current) => ({ ...current, [sport]: data.profile })); setMessage(`${sport} profile saved.`); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save profile."); }
    finally { setBusy(false); }
  }
  return <section className="profile-panel"><h3>Sport profiles</h3><p className="form-hint">Sport-specific attributes are stored separately. Historical free-text positions remain unchanged unless a Coach records a verified structured profile.</p>{playerSports.filter((sport) => SPORTS.includes(sport as typeof SPORTS[number])).map((sport) => {
    const profile = drafts[sport] ?? defaults[sport]; if (!profile) return null;
    return <div className="profile-form-card" key={sport}><h4>{sport} · {profiles[sport] ? "Profile" : "New profile"}</h4>
      {sport === "Cricket" ? <div className="profile-edit-grid">
        <label>PRIMARY ROLE<select value={String(profile.primaryRole)} onChange={(e) => update(sport,"primaryRole",e.target.value)}><option value="batter">Batter</option><option value="bowler">Bowler</option><option value="all_rounder">All-rounder</option><option value="wicketkeeper">Wicketkeeper</option></select></label>
        <ChoiceGroup label="SECONDARY ROLES" values={(profile.secondaryRoles as string[])??[]} onChange={(values)=>update(sport,"secondaryRoles",values)} options={[{value:"batter",label:"Batter"},{value:"bowler",label:"Bowler"},{value:"all_rounder",label:"All-rounder"},{value:"wicketkeeper",label:"Wicketkeeper"}]}/>
        <label>BATTING HAND<select value={String(profile.battingHand)} onChange={(e) => update(sport,"battingHand",e.target.value)}><option value="unknown">Unknown</option><option value="right">Right-handed</option><option value="left">Left-handed</option></select></label>
        <ChoiceGroup label="BATTING ORDER" values={(profile.battingPreferences as string[])??[]} onChange={(values)=>update(sport,"battingPreferences",values)} options={[{value:"opener",label:"Opener"},{value:"top_order",label:"Top order"},{value:"middle_order",label:"Middle order"},{value:"lower_order",label:"Lower order"},{value:"flexible",label:"Flexible"}]}/>
        <label>BOWLING ARM<select value={String(profile.bowlingArm)} onChange={(e) => update(sport,"bowlingArm",e.target.value)}><option value="unknown">Unknown</option><option value="right">Right-arm</option><option value="left">Left-arm</option><option value="not_applicable">Not applicable</option></select></label>
        <label>BOWLING STYLE<select value={String(profile.bowlingStyle ?? "")} onChange={(e) => update(sport,"bowlingStyle",e.target.value || undefined)}><option value="">Not recorded</option><option value="fast">Fast</option><option value="fast_medium">Fast-medium</option><option value="medium_fast">Medium-fast</option><option value="medium_pace">Medium pace</option><option value="off_spin">Off-spin</option><option value="leg_spin">Leg-spin</option><option value="left_arm_orthodox">Left-arm orthodox</option><option value="left_arm_wrist_spin">Left-arm wrist-spin</option><option value="other">Other documented style</option><option value="not_applicable">Not applicable</option></select></label>
        <ChoiceGroup label="FORMATS" values={profile.preferredFormats as string[]} onChange={(values)=>update(sport,"preferredFormats",values)} options={[{value:"T10",label:"T10"},{value:"T20",label:"T20"},{value:"one_day",label:"One-day"},{value:"multi_day",label:"Multi-day"},{value:"custom",label:"Custom"}]}/>
        <label className="check-label"><input type="checkbox" checked={Boolean(profile.wicketkeeper)} onChange={(e) => update(sport,"wicketkeeper",e.target.checked)}/> Wicketkeeping capability</label>
      </div> : <div className="profile-edit-grid">
        <label>PRIMARY POSITION<select value={String(profile.primaryPosition)} onChange={(e) => update(sport,"primaryPosition",e.target.value)}>{[["GK","Goalkeeper"],["CB","Centre-back"],["LB","Left-back"],["RB","Right-back"],["LWB","Left wing-back"],["RWB","Right wing-back"],["CDM","Defensive midfielder"],["CM","Central midfielder"],["CAM","Attacking midfielder"],["LM","Left midfielder"],["RM","Right midfielder"],["LW","Left winger"],["RW","Right winger"],["CF","Centre forward"],["ST","Striker"]].map(([code,label])=><option key={code} value={code}>{code} · {label}</option>)}</select></label>
        <ChoiceGroup label="SECONDARY POSITIONS" values={(profile.secondaryPositions as string[])??[]} onChange={(values)=>update(sport,"secondaryPositions",values)} options={[["GK","Goalkeeper"],["CB","Centre-back"],["LB","Left-back"],["RB","Right-back"],["LWB","Left wing-back"],["RWB","Right wing-back"],["CDM","Defensive midfielder"],["CM","Central midfielder"],["CAM","Attacking midfielder"],["LM","Left midfielder"],["RM","Right midfielder"],["LW","Left winger"],["RW","Right winger"],["CF","Centre forward"],["ST","Striker"]].map(([value,label])=>({value,label:`${value} · ${label}`}))}/>
        <label>PREFERRED FOOT<select value={String(profile.preferredFoot)} onChange={(e) => update(sport,"preferredFoot",e.target.value)}><option value="unknown">Unknown</option><option value="left">Left</option><option value="right">Right</option><option value="both">Both</option></select></label>
        <ChoiceGroup label="FORMATS" values={profile.preferredFormats as string[]} onChange={(values)=>update(sport,"preferredFormats",values)} options={[{value:"11v11",label:"11 a side"},{value:"9v9",label:"9 a side"},{value:"7v7",label:"7 a side"},{value:"5v5",label:"5 a side"},{value:"custom",label:"Custom"}]}/>
        <label className="check-label"><input type="checkbox" checked={Boolean(profile.goalkeeper)} onChange={(e) => update(sport,"goalkeeper",e.target.checked)}/> Goalkeeping capability</label>
      </div>}
      <div className="profile-edit-grid"><label>JERSEY NUMBER<input type="number" min="0" max="999" value={String(profile.jerseyNumber ?? "")} onChange={(e) => update(sport,"jerseyNumber",e.target.value === "" ? undefined : Number(e.target.value))}/></label><label>EXPERIENCE · YEARS<input type="number" min="0" max="80" value={String(profile.experienceYears ?? "")} onChange={(e) => update(sport,"experienceYears",e.target.value === "" ? undefined : Number(e.target.value))}/></label></div>
      <button className="button button-accent" disabled={busy} onClick={() => void save(sport)}>Save {sport} profile</button>
    </div>;
  })}{message&&<p className="auth-status" role="status">{message}</p>}</section>;
}

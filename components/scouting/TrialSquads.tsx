"use client";

import { FormEvent, useEffect, useState } from "react";
import type { Sport } from "../../lib/sports";

type Score = { playerId: string; name: string; photo?: string; average: number | null; scoredMatches: number };
type Squad = { id: string; sport: Sport; date: string; status: "draft" | "locked"; revision: number; selected?: Score[]; candidates?: Score[]; included?: boolean; average?: number | null; scoredMatches?: number };

function scoreText(average: number | null | undefined, count: number | undefined) {
  return average == null ? "No recorded score" : `${average.toFixed(2)} average · ${count} scored matches`;
}

export function TrialSquads({ role, sport }: { role: "coach" | "scout" | "player"; sport: Sport | "all" }) {
  const [squads, setSquads] = useState<Squad[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  async function load(signal?: AbortSignal) {
    const response = await fetch("/api/trial-squads", { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    setSquads(data.squads);
    setLoaded(true);
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);
  async function save(body: Record<string, unknown>) {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/trial-squads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw Error((await response.json()).error);
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save the squad."); }
    finally { setPending(false); }
  }
  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({ action: "generate", sport: fields.get("sport"), date: fields.get("date") });
  }
  const visible = squads.filter(squad => sport === "all" || squad.sport === sport);
  return <section className="panel trial-squads">
    <h2>{role === "player" ? "My Trial Results" : "Trial Squads"}</h2>
    {role === "coach" && <form className="trial-squad-actions" onSubmit={generate}>
      <label>Sport<select key={sport} name="sport" defaultValue={sport === "all" ? "Cricket" : sport}><option>Cricket</option><option>Football</option></select></label>
      <label>Trial date<input name="date" type="date" required /></label>
      <button className="button button-accent" disabled={pending}>Generate squad</button>
    </form>}
    {error && <p role="alert">{error} <button type="button" className="button" onClick={() => { setError(""); void load().catch(error => setError(error.message)); }}>Refresh squads</button></p>}
    {loaded && !visible.length && <p>No trial squads for this view.</p>}
    {visible.map(squad => <article className="trial-squad-card" key={squad.id}>
      <h3>{squad.sport} · <time dateTime={squad.date}>{squad.date}</time></h3>
      <p>{squad.status === "locked" ? "Locked · Final" : "Draft · Provisional"}{role === "coach" && ` · ${squad.selected?.length === 5 ? "Full" : "Short"} · ${squad.selected?.length ?? 0}/5`}</p>
      {role === "player" ? <p><strong>{squad.included ? "IN" : "OUT"}</strong> · {scoreText(squad.average, squad.scoredMatches)}</p> : <>
        <ul>{squad.selected?.map(player => <li key={player.playerId}>
          {player.photo && <img src={player.photo} alt="" width="36" height="36" />}
          <span><strong>{player.name}</strong> · {scoreText(player.average, player.scoredMatches)}</span>
        </li>)}</ul>
        {!squad.selected?.length && <p>No eligible selections to display.</p>}
      </>}
      {role === "coach" && squad.status === "draft" && <form key={squad.revision} className="trial-squad-actions" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const incomingId = fields.get("incoming");
        const outgoingId = fields.get("outgoing");
        if (!incomingId && !outgoingId) return;
        void save({ id: squad.id, revision: squad.revision, action: incomingId ? outgoingId ? "replace" : "add" : "remove", incomingId, outgoingId });
      }}>
        <label>Selected player<select name="outgoing"><option value="">Keep all selected</option>{squad.selected?.map(player => <option key={player.playerId} value={player.playerId}>{player.name}</option>)}</select></label>
        <label>Eligible candidate<select name="incoming"><option value="">No incoming player</option>{squad.candidates?.map(player => <option key={player.playerId} value={player.playerId}>{player.name} · {scoreText(player.average, player.scoredMatches)}</option>)}</select></label>
        <button className="button" disabled={pending}>Save change</button>
        <button type="button" className="button button-accent" disabled={pending} onClick={() => {
          if (window.confirm("Lock this squad permanently?")) void save({ action: "lock", id: squad.id, revision: squad.revision });
        }}>Lock squad</button>
      </form>}
    </article>)}
  </section>;
}

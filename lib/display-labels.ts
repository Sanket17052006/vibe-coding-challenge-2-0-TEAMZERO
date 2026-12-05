const labels: Record<string,string> = {
  spin_bowler:"Spin Bowler",spin_bolwer:"Spin Bowler",fast_bowler:"Fast Bowler",
  all_rounder:"All-rounder",wicket_keeper:"Wicketkeeper",wicketkeeper:"Wicketkeeper",
  centre_back:"Centre Back",center_back:"Centre Back",defensive_midfielder:"Defensive Midfielder",
  GK:"Goalkeeper",CB:"Centre Back",CDM:"Defensive Midfielder",CM:"Central Midfielder",
  CAM:"Attacking Midfielder",LB:"Left Back",RB:"Right Back",LW:"Left Winger",RW:"Right Winger",ST:"Striker",
};
export function displayLabel(value:string|undefined|null) {
  if(!value)return "Not recorded";
  return labels[value]??value.replaceAll("_"," ").replace(/\b\w/g,letter=>letter.toUpperCase());
}

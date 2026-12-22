// Each season/franchise tag represents a shared squad, not necessarily a
// shared playing XI. Missing profile data never earns similarity points.
export function mysteryOverlap(a,b){
  if(a.id===b.id)return 100;
  const close=(x,y,max,step)=>x&&y?Math.max(0,max-step*Math.abs(x-y)):0;
  const teammates=a.squads.some(tag=>b.squads.includes(tag));
  const sameTeam=a.team===b.team;
  const shared=a.teams.some(team=>b.teams.includes(team));
  const role=a.role===b.role?35:[a.role,b.role].includes("All-rounder")?12:0;
  const nation=a.country&&a.country===b.country?30:0;
  const franchise=(sameTeam?34:shared?13:0)+(teammates?23:0);
  const era=close(a.debut,b.debut,12,2)+close(a.last,b.last,10,2);
  const age=close(a.birth,b.birth,16,2);
  const experience=Math.max(0,8-Math.floor(Math.abs(a.matches-b.matches)/10));
  return Math.min(99,-52+franchise+role+nation+age+era+experience);
}

// Stretch positive overlap towards the hot end without rewarding unrelated
// guesses. A perfect profile match still cannot win on the wrong name.
export function mysteryScore(overlap){
  if(overlap<=0||overlap===100)return overlap;
  return Math.round(99*(1-(1-overlap/99)**2));
}

export function dailyWins(history,day){
  const wins=new Set();
  for(const r of history){
    if(r.day!==day)continue;
    if(["Grid","Hard Grid"].includes(r.game)&&r.score===9&&r.total===9)wins.add("Grid");
    if(["Top 10","Hard Top 10"].includes(r.game)&&r.score===10&&r.total===10&&r.detail!=="Revealed")wins.add("Top 10");
    if(r.game==="Higher or Lower"&&r.score>=5&&["Streak","Daily five"].includes(r.detail))wins.add(r.game);
    if(r.game==="Mystery Player"&&r.score===1&&r.total===1)wins.add(r.game);
  }
  return wins;
}

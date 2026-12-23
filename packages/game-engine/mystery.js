function group(role){
  if(role==="Spinner"||role==="Pacer")return "Bowler";
  return role==="Batsman"?"Batsman":"All-rounder";
}

export function mysteryClues(a,b){
  return {
    country:a.country===b.country?"match":"miss",
    team:!a.team||!b.team?"unknown":a.team===b.team?"match":"miss",
    role:a.role===b.role?"match":group(a.role)===group(b.role)?"partial":"miss",
    matches:a.matches===b.matches?"match":a.matches<b.matches?"higher":"lower"
  };
}

export function mysteryScore(a,b){
  if(a.id===b.id)return 100;
  const role=a.role===b.role?55:group(a.role)===group(b.role)?30:0;
  const nationality=a.country===b.country?40:0;
  const matches=26*Math.max(0,1-Math.abs(a.matches-b.matches)/100);
  // Omit the team dimension entirely if either player has no current contract.
  const teamWeight=a.team&&b.team?30:0;
  const team=a.team===b.team?teamWeight:0;
  return Math.round(151*(role+nationality+matches+team)/(121+teamWeight))-52;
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

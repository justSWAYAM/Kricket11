// Shared player identity, search, aggregation and game criteria.
const players = new Map(data.players.map(p => [p.id, p]));
const matches = new Map(data.matches.map(m => [m.id, m]));
const metrics = {r:'Runs', w:'Wickets', mat:'Matches', s:'Sixes', f:'Fours', ct:'Catches',
                 hundreds:'Centuries', fifties:'Fifties', best:'Highest score'};
const curated = {
  '4a8a2e3b':['MS Dhoni','Mahendra Singh Dhoni','Mahi'],
  'ba607b88':['Virat Kohli','King Kohli'],
  '271f83cd':['Suryakumar Yadav','SKY'],
  '740742ef':['Rohit Sharma','Hitman'],
  '495d42a5':['Ravichandran Ashwin'],
  'd2c2b2d5':['Sachin Tendulkar'],
  'db584dad':['Chris Gayle'],
  'e62dd25d':['Kagiso Rabada'],
  '9948e262':['Rassie van der Dussen'],
};
function group(items, key) {
  const groups = new Map();
  for (const row of items) {
    const k = key(row);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(row);
  }
  return groups;
}
const byPlayer = group(data.lines, x=>x.p);
const byMatch = group(data.lines, x=>x.m);
const internationals = group(data.international, x=>x.player_id);
const internationalOnly = [];
for(const [id,rows] of internationals){
  if(players.has(id)) continue;
  const {name,espn_id} = rows[0];
  internationalOnly.push({id,name,label:name,teams:new Set(rows.flatMap(x=>x.teams)),
    keys:[name,id,espn_id,...(data.registerNames[id]||[])].filter(Boolean).map(normalize),
    stats:{mat:rows.reduce((n,x)=>n+x.matches,0)}});
}
const seasons = [...new Set(data.matches.map(m=>m.season))].sort((a,b)=>b-a);
const franchises = [...new Set(data.teams.map(t=>t.franchise))].sort();
function normalize(s) {
  return String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
}
function totals(lines) {
  const t = {mat:lines.length, best:0, hundreds:0, fifties:0, five:0, bestW:0};
  const keys = ['r','b','f','s','d','w','l','c','ct','st'];
  for (const k of keys) t[k]=0;
  for (const line of lines) {
    for (const k of keys) t[k]+=line[k];
    t.best=Math.max(t.best,line.r);
    t.bestW=Math.max(t.bestW,line.w);
    if (line.r>=100) t.hundreds++;
    else if (line.r>=50) t.fifties++;
    if (line.w>=5) t.five++;
  }
  return t;
}
for (const p of data.players) {
  const names = curated[p.id] || [];
  p.label = names[0] || p.full || p.name;
  p.keys = [...new Set([...p.aliases,...names,p.name,p.full,p.id,...(p.espn||[])]
    .filter(Boolean).map(normalize))];
  p.teams = new Set(byPlayer.get(p.id).map(l=>l.t));
  p.stats = totals(byPlayer.get(p.id));
}
const duplicates = group(data.players,p=>p.label);
for (const list of duplicates.values()) {
  if (list.length>1) for (const p of list) p.label+=` · ${p.name} (${[...p.teams].join('/')})`;
}
function searchPlayers(value,includeInternational=false) {
  const q=normalize(value);
  if (!q) return [];
  const found=[];
  const pool=includeInternational?data.players.concat(internationalOnly):data.players;
  for (const p of pool) {
    let rank=3;
    for (const key of p.keys) {
      if (key===q) { rank=0; break; }
      if (key.startsWith(q)) rank=Math.min(rank,1);
      else if (key.includes(q)) rank=Math.min(rank,2);
    }
    if (rank<3) found.push({p,rank});
  }
  return found.sort((a,b)=>a.rank-b.rank || b.p.stats.mat-a.p.stats.mat).map(row=>row.p);
}
function rankings(lines,metric) {
  return Array.from(group(lines,x=>x.p),([id,rows])=>({player:players.get(id),stats:totals(rows)}))
    .sort((a,b)=>b.stats[metric]-a.stats[metric] || a.player.id.localeCompare(b.player.id));
}
function qualified(team,metric,threshold) {
  return data.players.filter(p=>p.teams.has(team) && p.stats[metric]>=threshold);
}
function randomItem(list) {
  return list[Math.floor(Math.random()*list.length)];
}
function shuffle(items) {
  const list=items.slice();
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}

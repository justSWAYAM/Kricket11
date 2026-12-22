const el=id=>document.getElementById(id);
const main=el('content'), year=el('year'), team=el('team'), metric=el('metric');
const input=el('search'), results=el('results');
let section, selected, matchId, highlighted=-1;
function node(tag,value,parent,cls=''){
  const element=document.createElement(tag);
  element.className=cls;
  element.textContent=value;
  if(parent) parent.append(element);
  return element;
}
function button(label,action,parent,cls=''){
  const b=node('button',label,parent,cls);
  b.onclick=action;
  return b;
}
function playerLink(p){
  return button(marked('player',p.id,p.label),()=>selectPlayer(p),null,'plain');
}
function tiles(items,parent=main){
  const grid=node('div','',parent,'tiles');
  for(const [label,value] of items){
    const tile=node('div','',grid,'tile');
    node('small',label,tile);
    node('strong',typeof value==='number'?value.toLocaleString('en-US'):value,tile);
  }
}
function table(title,headers,rows,makeCells=row=>row,parent=main){
  node('h2',title,parent);
  if(!rows.length) return node('p','No records in this selection.',parent);
  const panel=node('div','',parent,'panel');
  const grid=node('table','',panel);
  const head=grid.createTHead().insertRow();
  for(const h of headers) node('th',h,head);
  const body=grid.createTBody();
  let i=0;
  const more=button('',append,parent);
  function append(){
    const last=Math.min(i+40,rows.length);
    for(;i<last;i++){
      const tr=body.insertRow();
      for(const cell of makeCells(rows[i])) tr.insertCell().append(cell);
    }
    more.hidden=i===rows.length;
    more.textContent=`Show more · ${i} of ${rows.length}`;
  }
  append();
}
function closeSearch(){
  results.hidden=true;
  input.setAttribute('aria-expanded','false');
  input.removeAttribute('aria-activedescendant');
  highlighted=-1;
}
function search(){
  closeSearch();
  results.replaceChildren();
  if(!input.value.trim()) return;
  const list=searchPlayers(input.value,true);
  if(!list.length) node('p','No matching player. Try a surname or ESPN ID.',results);
  for(const [i,p] of list.slice(0,30).entries()){
    const b=button(marked('player',p.id,p.label),()=>{year.value=team.value='';selectPlayer(p)},results);
    b.id=`result-${i}`;
    b.setAttribute('role','option');
    node('small',`${p.name} · ${[...p.teams].join(' / ')}`,b);
  }
  if(list.length>30) node('p',`30 of ${list.length} matches · Type more to narrow`,results);
  input.setAttribute('aria-expanded','true');
  results.hidden=false;
}
input.oninput=search;
input.onfocus=search;
input.onkeydown=event=>{
  const list=results.querySelectorAll('button');
  if(event.key==='Escape') return closeSearch();
  if(results.hidden || !list.length) return;
  if(event.key==='Enter'){
    event.preventDefault();
    list[Math.max(highlighted,0)].click();
  }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault();
    highlighted=(highlighted<0 && event.key==='ArrowUp')?list.length-1:
      (highlighted+(event.key==='ArrowDown'?1:-1)+list.length)%list.length;
    list.forEach((b,i)=>{
      b.classList.toggle('active',i===highlighted);
      b.setAttribute('aria-selected',String(i===highlighted));
    });
    input.setAttribute('aria-activedescendant',list[highlighted].id);
    list[highlighted].scrollIntoView({block:'nearest'});
  }
};
document.addEventListener('click',e=>{if(!el('finder').contains(e.target)) closeSearch()});
document.addEventListener('focusin',e=>{if(!el('finder').contains(e.target)) closeSearch()});
function selectPlayer(p,internationalScope={}){
  input.value='';
  input.blur();
  closeSearch();
  selected=p;
  profileScope={...internationalScope};
  if(!players.has(p.id)) return openPage('Profile');
  if(!scope(byPlayer.get(p.id)).length) year.value=team.value='';
  openPage('Profile');
}
function scope(lines){
  const season=Number(year.value), code=team.value;
  return lines.filter(x=>(!season||matches.get(x.m).season===season)&&(!code||x.t===code));
}
function rate(n,d){return d?(n/d).toFixed(2):'—'}
const columns=['Mat','Runs','Balls','Avg','SR','HS','50s','100s','4s','6s','Wkts','Econ','5W','Ct','St'];
function cells(t){
  return [t.mat,t.r,t.b,rate(t.r,t.d),rate(100*t.r,t.b),t.best,t.fifties,t.hundreds,
          t.f,t.s,t.w,rate(6*t.c,t.l),t.five,t.ct,t.st];
}
function splitTable(title,lines,key){
  table(title,['Group',...columns],Array.from(group(lines,key),([label,rows])=>[label,...cells(totals(rows))]));
}
function showPlayers(lines){
  const ranks=rankings(lines,metric.value);
  const t=totals(lines);
  tiles([['Players',ranks.length],['Matches',group(lines,x=>x.m).size],['Batting runs',t.r],
         ['Wickets credited',t.w],['Sixes',t.s]]);
  table(`Players by ${metrics[metric.value].toLowerCase()}`,['Player',...columns],
    ranks,({player,stats})=>[playerLink(player),...cells(stats)]);
}
function showProfile(lines){
  if(!players.has(selected.id)){
    button('← International rankings',()=>openPage('International'),main,'plain');
    internationalStats(selected.id);
    return;
  }
  const p=selected, all=byPlayer.get(p.id);
  button('← All players',()=>openPage('Players'),main,'plain');
  const card=node('div','',main,'card');
  node('small','IPL career · All seasons',card);
  node('h3',`${matches.get(all[all.length-1].m).season} – ${matches.get(all[0].m).season}  /  ${[...p.teams].reverse().join(' · ')}`,card);
  node('p',[p.born&&`Born ${p.born}`,p.birthplace,p.citizenship&&p.citizenship.join(' / ')].filter(Boolean).join(' · '),card);
  node('p',`${p.stats.mat} appearances · ${p.stats.r} runs · ${p.stats.w} wickets · ${p.stats.ct} catches`,card);
  node('p',`Register: ${p.name} (${p.id}) · ESPN: ${(p.espn||[]).join(', ')}`,card);
  if(p.wikidata){
    const link=node('a','Biography source ↗',card);
    link.href='https://www.wikidata.org/wiki/'+p.wikidata;
    link.target='_blank'; link.rel='noopener';
  }
  internationalStats(p.id);
  node('h2','IPL · Selected season and franchise',main);
  if(!lines.length) return node('p','No IPL appearances in this selection. Reset the filters to see this career.',main);
  const t=totals(lines);
  tiles([['Matches',t.mat],['Runs',t.r],['Strike rate',rate(t.r*100,t.b)],['Highest score',t.best],
         ['Wickets',t.w],['Best wickets',t.bestW]]);
  table('Performance',['Season · Team',...columns],[['Selected total',...cells(t)],
    ...Array.from(group(lines,x=>`${matches.get(x.m).season} · ${x.t}`),([k,g])=>[k,...cells(totals(g))])]);
  const controls=node('div','',main,'actions');
  for(const view of ['Matches','Opponents','Venues','Head to head']){
    button(view,()=>{profileView=view;render()},controls,profileView===view?'active':'');
  }
  if(profileView==='Matches') showMatches(lines,true);
  if(profileView==='Opponents') splitTable('Against franchises',lines,x=>x.o);
  if(profileView==='Venues') splitTable('Venue labels as recorded',lines,x=>matches.get(x.m).venue);
  if(profileView==='Head to head'){
    node('p','Career matchups cover all franchises and seasons, regardless of filters.',main);
    for(const index of [0,1]){
      const rows=data.duels.filter(d=>d[index]===p.id).sort((a,b)=>b[3]-a[3]);
      table(index?'As bowler':'As batter',[index?'Batter':'Bowler','Bat runs','Balls faced','Outs','SR'],
        rows.map(d=>[playerLink(players.get(d[1-index])),d[2],d[3],d[4],rate(d[2]*100,d[3])]));
    }
  }
}
function showMatches(lines,personal=false){
  const games=group(lines,x=>x.m);
  table(`${games.size} matches`,['Date',...(personal?['Runs','Balls','Wkts']:[]),'Score','Result','Venue'],
    Array.from(games,([id,rows])=>{
      const m=matches.get(id), x=rows[0];
      const date=button(m.day,()=>{matchId=id;render();window.scrollTo(0,0)},null,'plain');
      return [date,...(personal?[x.r,x.b,x.w]:[]),marked('ipl_match',id,m.score),m.result,marked('venue',m.venue_id,m.venue)];
    }));
}
function matchDetail(){
  const m=matches.get(matchId);
  button('← Back to results',()=>{matchId=null;render()},main);
  node('h2',m.score,main);
  node('p',[m.day,m.stage,m.venue,`Result: ${m.result}`].filter(Boolean).join(' · '),main);
  for(const [code,lines] of group(byMatch.get(matchId),x=>x.t)){
    table(code,['Player','Runs','Balls','4s','6s','Wkts','Legal balls','Conceded','Ct','St'],
      lines.map(x=>[playerLink(players.get(x.p)),x.r,x.b,x.f,x.s,x.w,x.l,x.c,x.ct,x.st]));
  }
}
function showTeams(lines){
  const grouped=group(lines,x=>`${matches.get(x.m).season}-${x.t}`);
  table('Franchise seasons',['Franchise','Season','Matches','Wins','Win %','Players','Runs','Wkts'],
    data.teams.filter(t=>grouped.has(`${t.season}-${t.franchise}`)).map(t=>{
      const rows=grouped.get(`${t.season}-${t.franchise}`), totalsRow=totals(rows);
      return [button(marked('franchise',t.franchise,t.franchise),()=>{
        year.value=t.season;team.value=t.franchise;openPage('Players');
      }),t.season,t.matches,t.wins,rate(100*t.wins,t.matches),group(rows,x=>x.p).size,totalsRow.r,totalsRow.w];
    }));
}
function quality(){
  const q=data.quality;
  tiles([['Deliveries',q.deliveries],['Identities',q.identities],['Listed players',players.size],
         ['Aliases',q.aliases],['Super over innings',q.super_overs]]);
  node('h2','Coverage & validation',main);
  if(data.coverage.length){
    const grounds=Object.values(data.grounds);
    if(grounds.length) node('p',`${grounds.length} international grounds · ${grounds.filter(g=>g.aliases.length>1).length} with multiple historical labels. Grouped by Cricsheet venue ID.`,main);
    table('International archive',['Format','First match','Latest match','Matches','Players','IPL players'],
      data.coverage.map(c=>{
        const rows=data.international.filter(x=>x.format===c.format);
        return [c.format,c.first_seen,c.last_seen,c.matches,rows.length,rows.filter(x=>players.has(x.player_id)).length];
      }));
    node('p',`${data.players.filter(p=>internationals.has(p.id)).length} of ${players.size} IPL players have recorded internationals. ${data.quarantine.length} matches quarantined.`,main);
    for(const row of data.quarantine) node('p',`${row.format} ${row.match_id}: ${row.reason}`,main);
  }
  node('p',`Imported ${q.published} · Snapshot ${q.id.slice(0,12)} · Match totals, team assignments, head-to-head totals and reference seasons passed export checks.`,main);
  table('Player coverage',['Field','Present','Missing'],[
    ['International records (either source)',p=>reports.has(p.id)||internationals.has(p.id)],
    ['Reported career figures',p=>reports.has(p.id)],
    ['ESPN ID',p=>p.espn],['Wikidata profile',p=>p.wikidata],['Date of birth',p=>p.born],
    ['Birthplace',p=>p.birthplace],['Citizenship',p=>p.citizenship&&p.citizenship.length]
  ].map(([key,test])=>{const n=data.players.filter(test).length;return [key,n,players.size-n]}));
  if(data.legacy){
    table('V1 reconciliation',['Source','Rows','Linked','Held'],data.legacy,
      r=>[r.category,r.total,r.linked,r.total-r.linked]);
    node('p','Only match-backed identities are linked. Legacy leaderboard values are never added to game totals.',main);
    table('Held out of games',['Legacy label','Team','Source','Reason'],data.held,
      r=>[r.name,r.franchise,r.source,r.reason]);
  }
  table('Season coverage',['Season','First match','Last match','Matches'],
    Array.from(group(data.matches,m=>m.season),([s,ms])=>[s,ms[ms.length-1].day,ms[0].day,ms.length]));
}
let profileView='Matches';
function render(){
  main.replaceChildren();
  el('coverage').textContent=section==='International'||(section==='Profile'&&!players.has(selected.id))?
    `Men’s internationals / ${internationals.size} players / ${data.coverage.reduce((n,c)=>n+c.matches,0)} matches`:
    `IPL ${seasons[seasons.length-1]}–${seasons[0]}  /  ${players.size} players  /  ${matches.size} matches`;
  el('title').textContent=matchId?'Match details':section==='Profile'?selected.label:section==='Players'?'Player explorer':section;
  el('filters').hidden=!!matchId||['Games','Quality','International','Catalog'].includes(section)||
    (section==='Profile'&&!players.has(selected.id));
  metric.hidden=section!=='Players';
  for(const b of el('nav').children)
    b.classList.toggle('active',b.textContent===(section==='Profile'?(players.has(selected.id)?'Players':'International'):section));
  if(matchId) return matchDetail();
  if(section==='Profile') return showProfile(scope(byPlayer.get(selected.id)||[]));
  if(section==='International') return internationalRanks();
  if(section==='Quality') return quality();
  if(section==='Catalog') return showCatalog();
  if(section==='Games') return gameMenu();
  const lines=scope(data.lines);
  if(section==='Players') showPlayers(lines);
  if(section==='Matches') showMatches(lines);
  if(section==='Teams') showTeams(lines);
}
function openPage(name){
  section=name;matchId=null;profileView='Matches';
  closeSearch();input.value='';
  render();window.scrollTo(0,0);
}
for(const name of ['Players','International','Teams','Matches','Games','Catalog','Quality']) button(name,()=>openPage(name),el('nav'));
year.add(new Option('All seasons',''));
team.add(new Option('All franchises',''));
for(const s of seasons) year.add(new Option(s,s));
for(const f of franchises) team.add(new Option(f,f));
for(const [k,label] of Object.entries(metrics)) metric.add(new Option(`Rank: ${label}`,k));
for(const control of [year,team,metric]) control.onchange=render;
el('reset').onclick=()=>{
  year.value=team.value=input.value='';metric.value='r';closeSearch();render();
};

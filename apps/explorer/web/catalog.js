// Editorial priority affects only prompt sampling, not facts, rankings or accepted answers.
const picks=new Map(data.picks.map(p=>[`${p.kind}:${p.key}`,p]));
const pickFor=(kind,key)=>picks.get(`${kind}:${key}`);
function marked(kind,key,label){
  const pick=pickFor(kind,key);
  return pick?`${pick.tier==='iconic'?'★':'☆'} ${label}`:label;
}
for(const {player_id,name} of data.legacyAliases||[]){
  const p=players.get(player_id);
  if(p) p.keys.push(normalize(name));
}
for(const item of data.picks){
  if(item.kind!=='player') continue;
  const p=internationalPlayers.get(item.key);
  if(p) p.keys.push(normalize(item.label));
}

// One weighted permutation, without replacement. Recent prompts go to the
// end rather than becoming ineligible when the valid pool is small.
const recent=new Map();
function promptOrder(kind,items,key=x=>x){
  const history=recent.get(kind)||[];
  return items.map(item=>{
    const id=String(key(item));
    const weight=pickFor(kind,id)?.weight||1;
    return {item,recent:history.includes(id),score:-Math.log(1-Math.random())/weight};
  }).sort((a,b)=>Number(a.recent)-Number(b.recent)||a.score-b.score).map(x=>x.item);
}
function remember(kind,keys,limit=4){
  recent.set(kind,[...(recent.get(kind)||[]),...keys.map(String)].slice(-limit));
}
const kinds={venue:'Venues',player:'Players',franchise:'IPL franchises',team:'International teams',
             season:'IPL seasons',ipl_match:'IPL matches',international_match:'International matches'};
function showCatalog(){
  node('h2','Game catalog',main);
  node('p','★ Iconic · 5× weight     ☆ Featured · 2×     Unmarked · 1×. Priority changes how often prompts appear, never who qualifies.',main);
  if(!data.picks.length) return node('p','Publish catalog.csv to populate this view.',main);
  const controls=node('div','',main,'actions');
  const filter=node('select','',controls);
  filter.setAttribute('aria-label','Catalog category');
  for(const [kind,label] of Object.entries(kinds)) filter.add(new Option(label,kind));
  const output=node('div','',main);
  function update(){
    output.replaceChildren();
    const rows=data.picks.filter(p=>p.kind===filter.value);
    table(`${kinds[filter.value]} · ${rows.length}`,['Item','Priority','Key'],rows,p=>[
      button(marked(p.kind,p.key,p.label),()=>openPick(p),null,'plain'),p.tier,p.key
    ],output);
  }
  filter.onchange=update;update();
  node('p',`Catalog ${data.picks[0].version} · ${data.picks.length} reviewed picks. Edit catalog.csv to change priorities.`,main);
}
async function openPick(p){
  year.value=team.value='';
  if(p.kind==='player') return selectPlayer(internationalPlayers.get(p.key));
  if(p.kind==='franchise'||p.kind==='season'){
    if(p.kind==='franchise') team.value=p.key;
    else year.value=p.key;
    return openPage('Players');
  }
  if(p.kind==='ipl_match'){
    openPage('Matches');matchId=Number(p.key);render();return;
  }
  if(p.kind==='team'){
    Object.assign(rankingState,{team:p.key,opponent:'',ground:'',year:''});
    archiveFilters.format=data.international.some(x=>x.format==='Test'&&x.teams.includes(p.key))?'Test':'ODI';
    archiveFilters.scope='All players';
    return openPage('International');
  }
  const parent=node('div','',main);
  main.replaceChildren(parent);
  button('← Catalog',()=>openPage('Catalog'),parent);
  node('h2',p.label,parent);
  window.scrollTo(0,0);
  try{
    const games=await unpack('archive');
    if(!parent.isConnected) return;
    if(p.kind==='international_match'){
      const game=games.find(g=>String(g.id)===p.key);
      return internationalCard(parent,game,()=>openPage('Catalog'));
    }
    const fixtures=[...data.matches.filter(m=>m.venue_id===p.key),...games.filter(m=>m.ground===p.key)]
      .sort((a,b)=>b.day.localeCompare(a.day));
    table('Recorded matches',['Date','Format','Fixture','Result'],fixtures,m=>[
      button(m.day,()=>openPick({kind:m.format?'international_match':'ipl_match',key:String(m.id)})),
      m.format||'IPL',m.format?Object.keys(m.sides).join(' vs '):m.score,m.result
    ],parent);
  }catch(err){archiveError(parent,err)}
}

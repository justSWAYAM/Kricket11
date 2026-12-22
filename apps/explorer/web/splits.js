// The offline file keeps these two large datasets compressed until needed.
const unpacked = {};
async function unpack(key){
  if(!unpacked[key]){
    unpacked[key]=(async()=>{
      const bytes=Uint8Array.from(atob(data[key]),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).json();
    })();
  }
  return unpacked[key];
}
function archiveError(parent,error){
  console.error(error);
  node('p','Could not unpack the offline archive. Open this file in a current browser.',parent);
}
function fixtureRows(games,playerId,filters){
  const rows=[];
  for(const m of games){
    if(filters.format && filters.format!==m.format) continue;
    if(filters.year && !m.day.startsWith(filters.year)) continue;
    if(filters.ground && filters.ground!==m.ground) continue;
    const teams=Object.keys(m.sides);
    for(const team of teams){
      const opponent=teams[0]===team?teams[1]:teams[0];
      if(filters.team && filters.team!==team) continue;
      if(filters.opponent && filters.opponent!==opponent) continue;
      if(playerId && !m.sides[team].includes(playerId)) continue;
      for(const id of playerId?[playerId]:m.sides[team]){
        const lines=[];
        for(const innings of m.innings){
          const line=innings.lines.find(x=>x[0]===id);
          if(line) lines.push(line);
        }
        rows.push({id,m,team,opponent,lines});
      }
    }
  }
  return rows;
}
function figures(rows){
  const t={player_id:rows[0].id,teams:[...new Set(rows.map(x=>x.team))],matches:rows.length,
    innings:0,outs:0,runs:0,balls:0,high_score:null,hundreds:0,fifties:0,fours:0,sixes:0,
    bowled:0,legal:0,conceded:0,wickets:0,five_wickets:0,ten:0,catches:0,stumpings:0};
  for(const row of rows){
    let matchWickets=0;
    for(const [,bat,out,r,b,f,s,bowl,l,c,w,ct,st] of row.lines){
      t.innings+=bat;t.outs+=out;t.runs+=r;t.balls+=b;t.fours+=f;t.sixes+=s;
      if(bat) t.high_score=Math.max(t.high_score??0,r);
      if(r>=100) t.hundreds++;
      else if(r>=50) t.fifties++;
      t.bowled+=bowl;t.legal+=l;t.conceded+=c;t.wickets+=w;
      t.five_wickets+=Number(w>=5);matchWickets+=w;t.catches+=ct;t.stumpings+=st;
    }
    if(matchWickets>=10) t.ten++;
  }
  t.batting_avg=rate(t.runs,t.outs);
  return t;
}
const splitColumns=['Mat','Runs','Wkts','Inn','NO','Balls','HS','Avg','SR','100s','50s','4s','6s',
  'Bowl inn','Legal balls','Conceded','Bowl avg','Econ','Bowl SR','5W','10W match','Ct','St'];
function splitCells(rows){
  const t=figures(rows);
  return [t.matches,t.runs,t.wickets,t.innings,t.innings-t.outs,t.balls,t.high_score??'—',t.batting_avg,
    rate(100*t.runs,t.balls),t.hundreds,t.fifties,t.fours,t.sixes,t.bowled,t.legal,t.conceded,
    rate(t.conceded,t.wickets),rate(6*t.conceded,t.legal),rate(t.legal,t.wickets),
    t.five_wickets,t.ten,t.catches,t.stumpings];
}
function groundName(id){return data.grounds[id].name}
function breakdownControls(parent,state,values,change){
  const menus={};
  for(const [key,label] of [['format','formats'],['team','teams represented'],['opponent','opponents'],
                            ['ground','venues'],['year','years']]){
    if(!values[key]) continue;
    const select=node('select','',parent);
    select.setAttribute('aria-label',`Filter international ${label}`);
    select.add(new Option('All '+label,''));
    const options=[...new Set(values[key])];
    if(key==='ground') options.sort((a,b)=>groundName(a).localeCompare(groundName(b)));
    else if(key==='year') options.sort().reverse();
    else if(key!=='format') options.sort();
    for(const value of options) select.add(new Option(key==='ground'?groundName(value):value,value));
    menus[key]=select;
    select.value=state[key]||'';
    select.onchange=()=>{state[key]=select.value;change()};
  }
  button('Clear filters',()=>{
    for(const [key,menu] of Object.entries(menus)) state[key]=menu.value='';
    change();
  },parent);
  return menus;
}
const rankingState={};
let profileScope={};
async function rankingFilters(parent,format,show,context){
  try{
    const games=await unpack('archive');
    if(!parent.isConnected) return;
    const options=games.filter(m=>m.format===format);
    const teams=options.flatMap(m=>Object.keys(m.sides));
    const values={team:teams,opponent:teams,ground:options.map(m=>m.ground),year:options.map(m=>m.day.slice(0,4))};
    for(const key of Object.keys(values)){
      if(!values[key].includes(rankingState[key])) rankingState[key]='';
    }
    function update(){
      context.replaceChildren();
      if(!Object.values(rankingState).some(Boolean)){
        show(data.international.filter(r=>r.format===format));
        return;
      }
      const rows=fixtureRows(options,null,rankingState);
      const selectedGames=[...new Set(rows.map(x=>x.m))];
      if(selectedGames.length){
        const first=selectedGames.map(m=>m.innings[0].runs);
        const scores=selectedGames.flatMap(m=>m.innings.map(i=>i.runs));
        tiles([['Matches',selectedGames.length],['Grounds',new Set(selectedGames.map(m=>m.ground)).size],
          ['Avg first innings',rate(first.reduce((n,r)=>n+r,0),first.length)],
          ['Highest innings',Math.max(...scores)]],context);
        node('p','Ground figures include both sides in matching fixtures, including shortened innings. Player filters apply to the rankings below.',context);
      }
      show([...group(rows,row=>row.id).values()].map(figures));
    }
    breakdownControls(parent,rankingState,values,update);
    update();
  }catch(error){archiveError(parent,error)}
}
function internationalCard(parent,m,back){
  parent.replaceChildren();
  button('← Back to matches',back,parent);
  node('h2',`${m.day} · ${m.format} · ${Object.keys(m.sides).join(' vs ')}`,parent);
  node('p',[m.label,m.event,m.result&&`Result: ${m.result}`].filter(Boolean).join(' · '),parent);
  for(const innings of m.innings){
    const outs=innings.lines.reduce((n,line)=>n+line[2],0);
    const overs=`${Math.floor(innings.legal/6)}.${innings.legal%6}`;
    table(`${innings.no}. ${innings.team} ${innings.runs}/${outs} · ${overs} ov · ${innings.extras} extras`,
      ['Batter','Runs','Balls','4s','6s','SR'],innings.lines.filter(x=>x[1]).sort((a,b)=>b[3]-a[3]),
      ([id,,out,r,b,f,s])=>[playerLink(internationalPlayers.get(id)),`${r}${out?'':'*'}`,b,f,s,rate(100*r,b)],parent);
    table('Bowling',['Bowler','Legal balls','Runs','Wkts','Econ'],innings.lines.filter(x=>x[7]).sort((a,b)=>b[10]-a[10]),
      ([id,,,,,,,,l,c,w])=>[playerLink(internationalPlayers.get(id)),l,c,w,rate(6*c,l)],parent);
  }
}
async function internationalPairs(parent,id,rows){
  parent.textContent='Loading matchups…';
  try{
    const all=await unpack('pairings');
    if(!parent.isConnected) return;
    parent.replaceChildren();
    for(const index of [0,1]){
      const pairs=new Map();
      for(const {m} of rows){
        for(const line of all[m.id]||[]){
          if(line[index]!==id) continue;
          const other=line[1-index];
          const totals=pairs.get(other)||[0,0,0];
          for(let k=0;k<3;k++) totals[k]+=line[k+2];
          pairs.set(other,totals);
        }
      }
      table(index?'As bowler':'As batter',[index?'Batter':'Bowler','Bat runs','Balls faced','Outs','SR'],
        [...pairs].sort((a,b)=>b[1][1]-a[1][1]),
        ([pid,[r,b,w]])=>[playerLink(internationalPlayers.get(pid)),r,b,w,rate(100*r,b)],parent);
    }
  }catch(error){archiveError(parent,error)}
}
async function playerBreakdown(id,available){
  const root=node('section','',main,'splits');
  root.textContent='Loading international splits…';
  try{
    const games=await unpack('archive');
    if(!root.isConnected) return;
    root.replaceChildren();
    const state={...profileScope};
    const all=fixtureRows(games,id,state);
    const values={format:available,team:all.map(x=>x.team),opponent:all.map(x=>x.opponent),
      ground:all.map(x=>x.m.ground),year:all.map(x=>x.m.day.slice(0,4))};
    const filters=node('div','',root,'actions');
    const tabs=node('div','',root,'actions');
    const summary=node('div','',root), output=node('div','',root);
    const menus=breakdownControls(filters,state,values,update);
    let active='Opponents';
    for(const tab of ['Opponents','Venues','Years','Matches','Batter vs bowler']){
      button(tab,()=>{active=tab;update()},tabs);
    }
    function update(){
      profileScope={...state};
      for(const b of tabs.children) b.classList.toggle('active',b.textContent===active);
      summary.replaceChildren();output.replaceChildren();
      const rows=all.filter(({m,team,opponent})=>
        (!state.format||state.format===m.format)&&(!state.team||state.team===team)&&
        (!state.opponent||state.opponent===opponent)&&(!state.ground||state.ground===m.ground)&&
        (!state.year||m.day.startsWith(state.year)));
      if(!rows.length) return node('p','No recorded matches meet these filters. Try clearing a selection.',summary);
      if(state.ground){
        const v=data.grounds[state.ground];
        if(v.aliases.length>1) node('p','Recorded venue names: '+v.aliases.join(' · '),summary);
      }
      table('Filtered international performance',['Format',...splitColumns],
        [...group(rows,x=>x.m.format)],([key,list])=>[key,...splitCells(list)],summary);
      if(active==='Batter vs bowler') return internationalPairs(node('div','',output),id,rows);
      if(active==='Matches'){
        table(`${rows.length} international matches`,['Date','Format','Team','Against','Venue','Batting','Bowling','Result'],rows,
          ({m,team,opponent,lines})=>[
            button(m.day,()=>{internationalCard(output,m,update);output.scrollIntoView()},null,'plain'),
            m.format,team,opponent,m.label,
            lines.filter(x=>x[1]).map(x=>`${x[3]}${x[2]?'':'*'} (${x[4]})`).join(' & ')||'DNB',
            lines.filter(x=>x[7]).map(x=>`${x[10]}/${x[9]}`).join(' & ')||'—',m.result||'—'
          ],output);
        return;
      }
      const key={Opponents:'opponent',Venues:'ground',Years:'year'}[active];
      const groups=group(rows,x=>key==='year'?x.m.day.slice(0,4):key==='ground'?x.m.ground:x.opponent);
      const entries=[...groups];
      if(key!=='year') entries.sort((a,b)=>b[1].length-a[1].length);
      table(`By ${active.toLowerCase()} · ${state.format||'all formats'}`,[active,...splitColumns],entries,
        ([value,list])=>[button(key==='ground'?marked('venue',value,groundName(value)):key==='opponent'?marked('team',value,value):value,()=>{
          state[key]=menus[key].value=value;active='Matches';update();root.scrollIntoView();
        },null,'plain'),...splitCells(list)],output);
    }
    update();
  }catch(error){archiveError(root,error)}
}

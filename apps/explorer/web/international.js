const internationalPlayers=new Map([...players,...internationalOnly.map(p=>[p.id,p])]);
const formats=['Test','ODI','T20I'];
const reports=group(data.reported,r=>r.player_id);
const coverageNote='Recorded matches only, not official career totals. Historical coverage is incomplete and Cricsheet withholds Afghanistan matches.';
const archiveFilters={format:'Test',metric:'runs',scope:'All players'};

function internationalStats(id){
  if(reports.has(id)){
    const summaries=reports.get(id).slice().sort((a,b)=>formats.indexOf(a.format)-formats.indexOf(b.format));
    table('International · Reported career figures',
      ['Format','As of ↗','Mat','Runs','HS','Avg','100s','50s','Wkts','Bowl avg','Best','5W','Ct','St'],
      summaries.map(r=>{
        const source=node('a',r.as_of);
        source.href=`https://en.wikipedia.org/w/index.php?oldid=${r.revision}`;
        source.target='_blank';source.rel='noopener';
        const high=r.high_score===null?'—':`${r.high_score}${r.not_out?'*':''}`;
        return [r.format,source,r.matches,r.runs,high,r.batting_avg,r.hundreds,r.fifties,r.wickets,
          r.bowling_avg,r.best_bowling,r.five_wickets,r.catches,r.stumpings].map(v=>v??'—');
      }));
    node('p','Wikipedia snapshots may be outdated. Click the date for the source. These figures are separate from the match archive below.',main);
  }
  node('h2','International · Recorded matches',main);
  const rows=internationals.get(id);
  if(!rows){
    node('p','No linked international matches in this archive. This does not establish that the player is uncapped. '+coverageNote,main);
    return;
  }
  node('p',coverageNote+' IPL filters do not apply here.',main);
  const sorted=formats.map(fmt=>rows.find(r=>r.format===fmt)).filter(Boolean);
  if(data.archive) playerBreakdown(id,sorted.map(r=>r.format));
  table('Batting',['Format','Matches','Inn','NO','Runs','Balls','HS','Avg','SR','100s','50s','4s','6s'],
    sorted.map(r=>[r.format,r.matches,r.innings,r.not_outs,r.runs,r.balls,r.high_score??'—',
      r.batting_avg??'—',r.strike_rate??'—',r.hundreds,r.fifties,r.fours,r.sixes]));
  table('Bowling & fielding',['Format','Inn','Balls','Runs conceded','Wkts','Avg','Econ','SR','5W','10W match','Ct','St'],
    sorted.map(r=>[r.format,r.bowling_innings,r.legal_balls,r.conceded,r.wickets,r.bowling_avg??'—',
      r.economy??'—',r.bowling_sr??'—',r.five_wickets,r.ten_wickets,r.catches,r.stumpings]));
  table('Recorded span',['Format','Teams','First match','Latest match'],
    sorted.map(r=>[r.format,r.teams.join(' / '),r.first_seen,r.last_seen]));
}

function internationalRanks(){
  if(!data.coverage.length) return node('p','Import the international archive to browse these records.',main);
  const filters=node('div','',main,'actions');
  function dropdown(label,key,options){
    const select=node('select','',filters);
    select.setAttribute('aria-label',label);
    for(const [value,name] of options) select.add(new Option(name,value));
    select.value=archiveFilters[key];
    select.onchange=()=>{archiveFilters[key]=select.value;render()};
  }
  dropdown('International format','format',formats.map(f=>[f,f]));
  dropdown('International ranking','metric',Object.entries({
    runs:'Runs',wickets:'Wickets',matches:'Matches',hundreds:'Centuries',
    sixes:'Sixes',five_wickets:'Five-wicket hauls',catches:'Catches',stumpings:'Stumpings'
  }));
  dropdown('Player pool','scope',['All players','IPL players only'].map(x=>[x,x]));
  const {format,metric,scope}=archiveFilters;
  const c=data.coverage.find(x=>x.format===format);
  node('p',`${c.first_seen} – ${c.last_seen} · ${c.matches} men's ${format} matches. ${coverageNote}`,main);
  const context=node('div','',main);
  const panel=node('div','',main);
  function show(rows){
    rows=rows.filter(r=>scope==='All players'||players.has(r.player_id))
      .sort((a,b)=>b[metric]-a[metric]||b.matches-a.matches);
    panel.replaceChildren();
    table(`${rows.length} players · ${format}`,['Player','Team','Mat','Runs','HS','Avg','100s','6s','Wkts','5W','Ct','St'],
      rows,r=>{
        const p=internationalPlayers.get(r.player_id);
        return [button(marked('player',p.id,p.label),()=>selectPlayer(p,{...rankingState,format}),null,'plain'),r.teams.join(' / '),r.matches,r.runs,
        r.high_score??'—',r.batting_avg??'—',r.hundreds,r.sixes,r.wickets,r.five_wickets,r.catches,r.stumpings];
      },panel);
  }
  show(data.international.filter(r=>r.format===format));
  if(data.archive) rankingFilters(filters,format,show,context);
}

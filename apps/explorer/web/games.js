function gameMenu(){
  node('h2','Practice games',main);
  node('p','Play offline with answers calculated from recorded matches.',main);
  const cards=node('div','',main,'cards');
  for(const [title,description,play] of [
    ['Cricket Grid','Find nine different players who represented both teams.',()=>gridGame(false)],
    ['Hard Grid','Match franchises with career achievements.',()=>gridGame(true)],
    ['Top 10','Name the leaders for a season or across the IPL.',topTen],
    ['Higher or Lower','Compare career numbers over ten rounds.',higherLower],
  ]){
    const card=node('div','',cards,'card');
    node('h3',title,card);
    node('p',description,card);
    button(`Play ${title}`,play,card,'primary');
  }
}
function beginGame(title,description,restart){
  main.replaceChildren();
  const actions=node('div','',main,'actions');
  button('← Games',()=>openPage('Games'),actions);
  button('New game',restart,actions);
  node('h2',title,main);
  node('p',description,main);
  const status=node('strong','',main);
  status.setAttribute('aria-live','polite');
  return status;
}
function answerBox(submit){
  const form=node('div','',main,'card');
  const guess=node('input','',form);
  guess.type='search';guess.placeholder='Type a player name';guess.autocomplete='off';
  guess.setAttribute('aria-label','Guess player');
  const choices=node('div','',form,'choices');
  guess.oninput=()=>{
    choices.replaceChildren();
    const list=searchPlayers(guess.value);
    if(guess.value && !list.length) node('p','No matching player',choices);
    for(const p of list.slice(0,15)){
      button(p.label,()=>{
        guess.value='';choices.replaceChildren();
        submit(p);
        if(!form.hidden) guess.focus();
      },choices);
    }
  };
  guess.onkeydown=e=>{if(e.key==='Enter' && choices.querySelector('button')) choices.querySelector('button').click()};
  return form;
}
// Minimum remaining options first. A move is accepted only if unused players
// can still fill every other cell (including when two cells share a candidate).
function solve(cells,assigned=new Map()){
  if(assigned.size===cells.length) return assigned;
  const taken=new Set(assigned.values());
  let next, options;
  for(const [i,cell] of cells.entries()){
    if(assigned.has(i)) continue;
    const available=cell.filter(p=>!taken.has(p));
    if(!available.length) return null;
    if(!options||available.length<options.length){next=i;options=available}
  }
  for(const p of options){
    const answer=solve(cells,new Map(assigned).set(next,p));
    if(answer) return answer;
  }
  return null;
}
function newGrid(hard){
  const pool=franchises.filter(f=>data.players.filter(p=>p.teams.has(f)).length>=80);
  const achievements=[['r',1000],['w',30],['s',30],['ct',20],['mat',75],['f',100]];
  for(let attempt=0;attempt<100;attempt++){
    const order=promptOrder('franchise',pool), rows=order.slice(0,3);
    const cols=hard?shuffle(achievements).slice(0,3):order.slice(3,6);
    const cells=rows.flatMap(t=>cols.map(c=>hard?qualified(t,...c):
      data.players.filter(p=>p.teams.has(t)&&p.teams.has(c))));
    if(cells.every(c=>c.length>=2) && solve(cells)){
      remember('franchise',hard?rows:[...rows,...cols],1);
      return {rows,cols:cols.map(c=>hard?`${c[1]}+ ${metrics[c[0]]}`:c),cells};
    }
  }
  return null;
}
function gridGame(hard){
  const puzzle=newGrid(hard);
  const status=beginGame(hard?'Hard Grid':'Cricket Grid',
    `Select a cell, then choose a player. Use each player once. ${hard?'Numbers are IPL career totals across all teams.':'Each player must have appeared for both franchises.'}`,
    ()=>gridGame(hard));
  if(!puzzle){status.textContent='No solvable grid found. Try a new game.';return}
  const {rows,cols,cells}=puzzle;
  const board=node('div','',main,'board');
  const answers=new Map(), squares=[];
  let active=0;
  function select(i){
    active=i;
    squares.forEach((b,j)=>b.classList.toggle('active',i===j));
    status.textContent=`${answers.size}/9 · ${rows[Math.floor(i/3)]} × ${cols[i%3]}`;
  }
  node('span','',board);
  for(const c of cols) node('strong',c,board);
  rows.forEach((r,i)=>{
    node('strong',r,board);
    cols.forEach((c,j)=>{
      const index=i*3+j;
      const square=button('+',()=>{select(index);form.querySelector('input').focus()},board);
      square.setAttribute('aria-label',`${r} × ${c}`);
      squares.push(square);
    });
  });
  function fill(i,p){
    answers.set(i,p);
    squares[i].textContent=p.label;squares[i].disabled=true;squares[i].className='correct';
  }
  const form=answerBox(p=>{
    if([...answers.values()].includes(p)) return status.textContent='Already used. Try another player.';
    if(!cells[active].includes(p)) return status.textContent='That player does not match this cell.';
    if(!solve(cells,new Map(answers).set(active,p)))
      return status.textContent='Valid, but needed in another cell. Try a different player.';
    fill(active,p);
    if(answers.size===9){
      status.textContent='9/9 · Grid complete!';form.hidden=reveal.hidden=true;
    }else select(squares.findIndex(b=>!b.disabled));
  });
  const reveal=button('Show solution',()=>{
    const solution=solve(cells,answers);
    status.textContent=`${answers.size}/9 solved · One possible solution`;
    for(const [i,p] of solution) if(!answers.has(i)){fill(i,p);squares[i].className=''}
    form.hidden=reveal.hidden=true;
  },main);
  select(0);
}
function topTen(){
  const season=Math.random()<0.15?null:promptOrder('season',seasons)[0];
  if(season) remember('season',[season],3);
  const k=randomItem(['r','w','f','s','ct']);
  const ranks=rankings(data.lines.filter(x=>!season||matches.get(x.m).season===season),k);
  const cutoff=ranks[9].stats[k];
  const eligible=ranks.filter(row=>row.stats[k]>=cutoff);
  const status=beginGame(`Top 10 · ${metrics[k]} · ${season||'All seasons'}`,
    'Name ten players. Anyone tied at the cutoff counts. Three misses end the round.',topTen);
  const found=new Set(), attempted=new Set();
  let misses=0;
  const list=node('div','',main,'actions');
  function update(){status.textContent=`${found.size}/10 found · ${3-misses} misses left`}
  function finish(){
    form.hidden=reveal.hidden=true;
    status.textContent=found.size===10?'10/10 · Perfect list!':`${found.size}/10 · Round over`;
    table('Leaders including ties',['Player',metrics[k],'Found'],eligible.map(row=>
      [row.player.label,row.stats[k],found.has(row.player)?'Yes':'—']));
  }
  const form=answerBox(p=>{
    if(attempted.has(p)) return status.textContent='Already tried. Pick another player.';
    attempted.add(p);
    const row=eligible.find(r=>r.player===p);
    if(row) found.add(p); else misses++;
    node('span',`${p.label} ${row?'✓':'✕'}`,list);
    update();
    if(misses===3||found.size===10) finish();
  });
  const reveal=button('Reveal answers',finish,main);
  update();
}
function higherLower(){
  const status=beginGame('Higher or Lower','Compare career totals across all IPL teams.',higherLower);
  const panel=node('div','',main);
  let round=0,score=0;
  function ask(){
    round++;panel.replaceChildren();
    status.textContent=`Round ${round}/10 · ${score} correct`;
    const key=randomItem(['r','w','s','mat','ct']);
    const pool=data.players.filter(p=>p.stats.mat>=30&&p.stats[key]>0);
    const order=promptOrder('player',pool,p=>p.id);
    const first=order[0],second=order.find(p=>p.stats[key]!==first.stats[key]);
    remember('player',[first.id,second.id],8);
    node('h2',`Career ${metrics[key].toLowerCase()}`,panel);
    tiles([[first.label,first.stats[key]],[second.label,'?']],panel);
    node('p',`Did ${second.label} record more or fewer than ${first.label}?`,panel);
    const actions=node('div','',panel,'actions');
    for(const higher of [true,false]) button(higher?'Higher':'Lower',()=>{
      const correct=(second.stats[key]>first.stats[key])===higher;
      if(correct) score++;
      actions.replaceChildren();
      panel.querySelectorAll('.tile strong')[1].textContent=second.stats[key];
      status.textContent=`${correct?'Correct':'Incorrect'} · ${score}/${round}`;
      button(round===10?'Play again':'Next round',round===10?higherLower:ask,actions,'primary');
    },actions);
  }
  ask();
}


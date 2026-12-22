// Only career totals decide answers. These floors keep part-time contributions
// and very short careers from turning comparisons into obscure trivia.
const floors={runs:400,wickets:20,sixes:20,catches:15,fours:40};

// Similar totals are harder, particularly for similar workloads. A lower
// total despite many more opportunities can also defeat the obvious guess.
export function comparisonDifficulty(a,b,metric){
  const [high,low]=a[metric]>b[metric]?[a,b]:[b,a];
  const workload=metric==="wickets"?"legal":metric==="catches"?"matches":"balls";
  const ratio=low[metric]/high[metric];
  const exposure=low[workload]/high[workload];
  const similar=Math.min(exposure,1/exposure);
  const reversal=Math.min(1,Math.max(0,(exposure-1)*2));
  return .74*ratio+.16*similar+.10*reversal;
}

// Server-side, once per cached edition. Weighted sampling without replacement
// within each stratum; cap appearances to keep the stars from crowding it out.
export function buildStreakDeck(career,random=Math.random){
  const players=career.filter(p=>p.matches>=30);
  const decks=[];
  for(const [metric,min] of Object.entries(floors)){
    const pools=[[],[],[],[]];
    for(let i=0;i<players.length;i++){
      const a=players[i];
      if(a[metric]<min)continue;
      for(let j=0;j<i;j++){
        const b=players[j];
        if(b[metric]<min||a[metric]===b[metric]||a.name===b.name||a.id===b.id)continue;
        if(Math.max(a.matches,b.matches)<60&&a.weight===1&&b.weight===1)continue;
        const difficulty=comparisonDifficulty(a,b,metric);
        const tier=difficulty<.44?0:difficulty<.65?1:difficulty<.81?2:3;
        const priority=-Math.log(1-random())/(a.weight*b.weight);
        pools[tier].push({i,j,priority});
      }
    }
    const tiers=pools.map(pool=>{
      const counts=new Uint8Array(players.length),pairs=[];
      for(const {i,j} of pool.sort((a,b)=>a.priority-b.priority)){
        if(counts[i]>=8||counts[j]>=8)continue;
        counts[i]++;counts[j]++;
        pairs.push(i,j);
        if(pairs.length===192)break;
      }
      return pairs;
    });
    // Flat index pairs avoid duplicating player names and values in the pack.
    if(tiers.every(pairs=>pairs.length>=64))
      decks.push({metric,values:players.map(p=>p[metric]),tiers});
  }
  if(decks.length<3)throw Error("Insufficient eligible IPL comparison pools");
  return {ids:players.map(p=>p.id),decks};
}

// Odds of using the late-game distribution double every four correct calls.
// Blend rather than switch: every tier remains possible at every streak.
export function streakWeights(score){
  const late=1/(1+2**((13-score)/4));
  return [.60-.54*late,.30-.10*late,.09+.34*late,.01+.30*late];
}

export function drawComparison(deck,score,recent=[],random=Math.random){
  const weights=streakWeights(score);
  let roll=random(),tier=0;
  while(tier<3&&(roll-=weights[tier])>=0)tier++;
  const last=recent.at(-1);
  const metrics=deck.decks.filter(d=>d.metric!==last?.metric);
  const start=Math.floor(random()*metrics.length);
  const blocked=new Set(recent.slice(-8).flatMap(q=>[q.a,q.b]));
  const used=new Set(recent.map(q=>Math.min(q.a,q.b)*deck.ids.length+Math.max(q.a,q.b)));
  // Relax the player cooldown before the pair cooldown. Even a very long
  // streak has bounded memory and no unbounded retry loop.
  for(let pass=0;pass<3;pass++){
    for(let k=0;k<metrics.length;k++){
      const {metric,tiers,values}=metrics[(start+k)%metrics.length];
      const pairs=tiers[tier];
      const offset=2*Math.floor(random()*pairs.length/2);
      for(let n=0;n<pairs.length;n+=2){
        const i=(offset+n)%pairs.length;
        let a=pairs[i],b=pairs[i+1];
        if(pass===0&&(blocked.has(a)||blocked.has(b)))continue;
        if(pass<2&&used.has(b*deck.ids.length+a))continue;
        if(pass===2&&last&&[last.a,last.b].includes(a)&&[last.a,last.b].includes(b))continue;
        if(random()<.5)[a,b]=[b,a];
        return {a,b,metric,tier,first:values[a],second:values[b]};
      }
    }
  }
  throw Error("No playable comparison");
}

export const pages=[
  {path:"/",route:"Home",name:"Kricket11",title:"Kricket11 | Free IPL Cricket Games, Quizzes & Player Stats",
    description:"Play free IPL trivia on Kricket11. Solve Cricket Grid, guess the Mystery Player, chase a target or challenge a friend in an online room.",
    heading:"What can you play on Kricket11?",
    guide:"Kricket11 is a collection of free cricket games based on Indian Premier League records. Play as a guest, start a private Cricket Grid room with a friend, or take on four daily challenges. The daily games reset at midnight India time."},
  {path:"/cricket-grid",route:"Grid",name:"Cricket Grid",title:"IPL Cricket Grid – Solo & Multiplayer Puzzle | Kricket11",
    description:"Fill a 3×3 cricket grid with IPL players who match both clues. Play solo, pass the phone or invite a friend to an online room.",
    heading:"How do you solve Cricket Grid?",
    guide:"Choose a square and name a player who fits its row and column. For example, a Mumbai Indians and Chennai Super Kings intersection needs a player who represented both teams. Use each player only once. Save versatile players for the trickiest squares."},
  {path:"/top-10",route:"Top 10",name:"Top 10",title:"IPL Top 10 Quiz – Guess the Stat Leaders | Kricket11",
    description:"Can you name the ten IPL leaders for runs, wickets, sixes, fours or catches? Play all-time and single-season cricket quizzes.",
    heading:"How does the Top 10 quiz work?",
    guide:"Read the category and enter names in any order. Easy uses all-time IPL totals; Hard focuses on one season. Players tied for tenth qualify too. Find ten names before your turns run out."},
  {path:"/higher-or-lower",route:"Higher or Lower",name:"Higher or Lower",title:"IPL Higher or Lower – Cricket Stats Game | Kricket11",
    description:"Compare two IPL players and predict whose career stat is higher. Build a streak and share your score with friends.",
    heading:"Which player has the higher IPL total?",
    guide:"Look at the stat above the players before you pick. A batter who hit more sixes may have fewer fours. Choose higher or lower for the second player and keep your streak alive with each correct call."},
  {path:"/mystery-player",route:"Daily/Mystery Player",name:"Mystery Player",title:"Guess the IPL Mystery Player – Daily Cricket Quiz | Kricket11",
    description:"Guess today’s hidden IPL player from nationality, team, role and matches. Finish the daily puzzle to unlock unlimited practice rounds.",
    heading:"How do you find the Mystery Player?",
    guide:"Start with any IPL player. Each guess gives clues about nationality, team, role and matches played. The hidden player has at least 50 matches. A score of 100 means you found them. Play more draws a new practice player without changing your daily result."},
  {path:"/chase-master",route:"Chase Master",name:"Chase Master",title:"Chase Master – 15-Ball IPL Cricket Quiz | Kricket11",
    description:"Chase a target in 15 balls with 30 seconds per IPL question. Pick players just over the stat threshold to score more runs.",
    heading:"How do you score six in Chase Master?",
    guide:"Pick the closest player above the mark. For more than 1,000 IPL runs, a player with 1,050 earns six, while 1,000 scores a dot. Each question lasts 30 seconds. Chase 20 runs on Easy or try 60 on Legendary."},
  {path:"/daily-challenge",route:"Daily",name:"Daily Challenge",title:"Daily IPL Cricket Challenge – Four Games | Kricket11",
    description:"Solve Mystery Player, Cricket Grid, Top 10 and Higher or Lower in one daily IPL challenge. A new edition starts at midnight IST.",
    heading:"When does the daily challenge reset?",
    guide:"A new challenge starts every day at midnight IST (UTC+5:30). Find the hidden player, complete the grid without hints, name ten leaders and make five correct comparisons in a row. Play in any order and retry until you win all four."},
  {path:"/ipl-player-stats",route:"Player stats",name:"IPL Player Stats",title:"IPL Player Stats – Career Runs, Wickets & Sixes | Kricket11",
    description:"Search IPL players by name or nickname to compare career matches, runs, wickets and sixes in regular innings.",
    heading:"What do the IPL career totals include?",
    guide:"Search by player name or nickname to see matches, runs, wickets and sixes across IPL teams and seasons. The archive uses regular innings from Cricsheet, excluding Super Overs. Player names and aliases may vary between sources."}
];
export const byPath=(path:string)=>pages.find(p=>p.path===path);
export const byRoute=(route:string)=>pages.find(p=>p.route===route);
export function structuredData(p:typeof pages[number],origin:string){
  const site={"@type":"WebSite",name:"Kricket11",url:origin+"/"};
  const home=p.path==="/";
  return {"@context":"https://schema.org",...(home?site:{
    "@type":p.route==="Player stats"?"WebPage":"Game",name:p.name,url:origin+p.path,isPartOf:site
  }),inLanguage:"en",description:p.description,image:origin+"/kricket11.jpg",isAccessibleForFree:true};
}

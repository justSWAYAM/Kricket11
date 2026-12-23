export function MysteryMark(){
  return <svg className="mysteryMark" viewBox="0 0 96 96" aria-hidden="true">
    <defs>
      <linearGradient id="kit" x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="#caffeb"/><stop offset=".5" stopColor="#77e5ba"/><stop offset="1" stopColor="#32a989"/>
      </linearGradient>
    </defs>
    <g transform="rotate(-9 48 48)" strokeLinejoin="round">
      <path fill="url(#kit)" stroke="#abf7dd" strokeWidth="1.5" d="M34 10 12 20 3 41l17 8 5-10v44q23 6 46 0V39l5 10 17-8-9-21-22-10Q48 16 34 10Z"/>
      <path fill="#12352f" d="M34 10q14 6 28 0-1 11-14 15Q35 21 34 10M4 39l17 8 2-4-17-8m86 4-17 8-2-4 17-8"/>
      <path fill="none" stroke="#125649" strokeWidth="2" d="m12 24 21-10m51 10L63 14M25 80q23 5 46 0"/>
      <path fill="#104239" opacity=".25" d="m25 39 7 39-7 2m46-41-7 39 7 2"/>
      <path fill="none" stroke="#0b3029" strokeWidth="7" strokeLinecap="round" d="M38 42c1-12 21-13 21 0 0 9-11 8-11 16"/>
      <circle cx="48" cy="69" r="4.2" fill="#0b3029"/>
    </g>
  </svg>;
}

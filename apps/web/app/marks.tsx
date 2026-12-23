/** A stitched shirt for an unclaimed square, including the miniature home board. */
export function PlayerSlot({size=32}:{size?:number}){
  return <svg className="playerSlot" aria-hidden="true" viewBox="0 0 32 32" width={size} height={size}
    fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <path fill="currentColor" fillOpacity=".08" d="M11.8 4.5Q16 6 20.2 4.5l6 2.7 3.3 7.2-5.2 2.4-1.3-3v13q-7 1.4-14 0v-13l-1.3 3-5.2-2.4 3.3-7.2Z"/>
    <path d="M11.8 4.5Q12 8 16 9.6q4-1.6 4.2-5.1M5 11l3.3 1.5M27 11l-3.3 1.5"/>
    <path strokeWidth="2" d="M13.8 14.2h4.4l-3.4 7"/>
  </svg>;
}

export function SuccessMark({size=22,label}:{size?:number;label?:string}){
  return <svg className="successMark" role={label?"img":undefined} aria-label={label} aria-hidden={!label}
    width={size} height={size} viewBox="0 0 28 28" fill="none">
    <circle cx="14" cy="14" r="13" fill="#163f35"/>
    <circle cx="14" cy="13.3" r="12" fill="#78e5bb" stroke="#baf9df" strokeWidth=".9"/>
    <path d="M3 14a11 11 0 0 1 20-7Q10 8 3 14" fill="white" opacity=".24"/>
    <path d="m8 13.6 4.1 4.2 8.1-9" stroke="#10362c" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

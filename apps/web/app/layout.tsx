import "@fontsource-variable/manrope";
import "@fontsource-variable/newsreader";
import "lenis/dist/lenis.css";
import "./styles.css";
import "./match.css";
import "./games.css";
import "./profile.css";
import type { ReactNode } from "react";

export const metadata = {title:"Cricket11 · Cricket trivia & games",description:"Play Cricket Grid, Top 10 and Higher or Lower with real IPL stats."};

export default function Layout({children}:{children:ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}

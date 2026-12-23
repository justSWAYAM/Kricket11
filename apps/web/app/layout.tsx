import "@fontsource-variable/manrope";
import "@fontsource-variable/newsreader";
import "lenis/dist/lenis.css";
import "./styles.css";
import "./match.css";
import "./games.css";
import "./profile.css";
import type { ReactNode } from "react";
import {connection} from "next/server";

export const metadata = {title:"Cricket11 · Cricket trivia & games",description:"Play Cricket Grid, Top 10 and Higher or Lower with real IPL stats."};

export default async function Layout({children}:{children:ReactNode}) {
  await connection();
  return <html lang="en"><body>{children}</body></html>;
}

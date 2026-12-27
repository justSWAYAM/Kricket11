import type {MetadataRoute} from "next";
import {origin} from "./origin";
export const dynamic="force-dynamic";
export default function robots():MetadataRoute.Robots{
  return {rules:{userAgent:"*",allow:"/",disallow:["/api/","/grid-live"]},sitemap:origin()+"/sitemap.xml"};
}

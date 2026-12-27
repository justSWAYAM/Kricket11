import type {MetadataRoute} from "next";
import {origin} from "./origin";
import {pages} from "./site";
export const dynamic="force-dynamic";
export default function sitemap():MetadataRoute.Sitemap{
  return pages.map(p=>({url:origin()+p.path}));
}

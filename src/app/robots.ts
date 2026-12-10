import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // /login isn't Disallow'd here on purpose: Disallow stops crawling
      // entirely, which would stop a crawler from ever seeing the noindex
      // tag on that page (see src/app/login/page.tsx) and could leave a
      // bare, snippet-less URL sitting in search results instead of being
      // properly dropped. /dashboard and /api are blocked outright since
      // they sit behind auth and have nothing for a crawler to index.
      disallow: ["/dashboard", "/api"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

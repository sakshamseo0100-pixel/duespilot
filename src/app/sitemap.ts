import type { MetadataRoute } from "next";
import { solutions } from "@/lib/solutions-data";
import { articles } from "@/lib/resources-data";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    "",
    "/platform",
    "/solutions",
    "/how-it-works",
    "/managed-services",
    "/pricing",
    "/about",
    "/contact",
    "/resources",
    "/signup",
    "/legal/privacy-policy",
    "/legal/terms-of-service",
    "/legal/data-retention",
    // /login and everything under /dashboard are intentionally excluded —
    // they're noindex (see robots metadata on those pages) and have no
    // SEO value, so they shouldn't be submitted to search engines.
  ].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: route === "" ? 1 : 0.7,
  }));

  const solutionRoutes = solutions.map((s) => ({
    url: `${SITE_URL}/solutions/${s.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  const articleRoutes = articles.map((a) => ({
    url: `${SITE_URL}/resources/${a.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  return [...staticRoutes, ...solutionRoutes, ...articleRoutes];
}

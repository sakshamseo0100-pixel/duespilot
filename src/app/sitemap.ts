import type { MetadataRoute } from "next";
import { solutions } from "@/lib/solutions-data";
import { articles } from "@/lib/resources-data";

const SITE_URL = "https://duespilot.in";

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
    "/login",
    "/legal/privacy-policy",
    "/legal/terms-of-service",
    "/legal/data-retention",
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

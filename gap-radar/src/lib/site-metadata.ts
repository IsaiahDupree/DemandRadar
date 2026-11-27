import type { Metadata } from "next";

export const siteOrigin = "https://demandradar.app";

export const publicPages = {
  "/": {
    title: "DemandRadar | Market Gap Research",
    description: "Research market gaps using ad and discussion signals. Review competitors, customer evidence, and opportunities for your next product.",
  },
  "/demo": {
    title: "Market Gap Research Demo | DemandRadar",
    description: "Explore a DemandRadar example report to see how market signals, competitor ads, and customer discussions surface possible opportunities.",
  },
  "/pricing": {
    title: "Plans and Pricing | DemandRadar",
    description: "Compare DemandRadar plans, research limits, and features to find an option for your market research workflow.",
  },
};

export function publicPageMetadata(path: keyof typeof publicPages): Metadata {
  const { title, description } = publicPages[path];

  return {
    title,
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "DemandRadar", title, description, url: path },
    twitter: { card: "summary_large_image", title, description },
  };
}

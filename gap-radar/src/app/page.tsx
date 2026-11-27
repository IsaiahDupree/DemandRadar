import Home from "./home-content";
import { publicPageMetadata, siteOrigin } from "@/lib/site-metadata";

export const metadata = publicPageMetadata("/");

export default function HomePage() {
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "DemandRadar",
    url: siteOrigin,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }} />
      <Home />
    </>
  );
}

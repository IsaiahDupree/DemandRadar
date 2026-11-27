import { publicPageMetadata } from "@/lib/site-metadata";

export const metadata = publicPageMetadata("/demo");

export default function PublicPageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

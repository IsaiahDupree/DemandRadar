import { publicPageMetadata } from "@/lib/site-metadata";

export const metadata = publicPageMetadata("/pricing");

export default function PublicPageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

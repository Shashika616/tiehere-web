import type { Metadata } from "next";
import Doc from "@/components/ui/Doc";
import { legalPage } from "@/lib/legal";

// Static, refreshed hourly from the server's current version (lib/legal.ts).
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How TieHere collects, uses, shares and keeps personal data, and the rights you have over it.",
};

export default async function Page() {
  const doc = await legalPage("privacy");
  return (
    <Doc kicker="privacy" title={doc.title} lede={doc.lede}>
      {doc.body}
    </Doc>
  );
}

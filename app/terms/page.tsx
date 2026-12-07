import type { Metadata } from "next";
import Doc from "@/components/ui/Doc";
import { legalPage } from "@/lib/legal";

// Static, refreshed hourly from the server's current version (lib/legal.ts).
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "The agreement between you and Ashiru Labs for using TieHere in Sri Lanka.",
};

export default async function Page() {
  const doc = await legalPage("terms");
  return (
    <Doc kicker="terms" title={doc.title} lede={doc.lede}>
      {doc.body}
    </Doc>
  );
}

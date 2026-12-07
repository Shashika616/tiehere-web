import type { Metadata } from "next";
import Link from "next/link";
import Doc from "@/components/ui/Doc";
import { legalSection } from "@/lib/legal";

// What is kept is section 10 of the privacy policy itself, so this page can
// never say something different from it (lib/legal.ts).
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to delete your TieHere account, and what is kept afterwards.",
};

export default async function Page() {
  const kept = await legalSection("privacy", 10);
  const href = `/privacy#${kept?.id ?? "10-deleting-your-account"}`;
  return (
    <Doc
      kicker="account"
      title="Delete your account"
      lede="You can delete your account from inside the app at any time. It is deleted straight away."
    >
      <h2 id="in-the-app">In the app</h2>
      <ul>
        <li>Open TieHere and go to Profile.</li>
        <li>Tap Delete account.</li>
        <li>Read what will be deleted, then tap Delete my account.</li>
      </ul>
      <p>
        If you are hosting a meetup that people are still waiting on, the app asks you to finish or
        cancel it first.
      </p>

      <h2 id="without-the-app">If you cannot open the app</h2>
      <p>
        Email <a href="mailto:info@tiehere.com">info@tiehere.com</a> and ask us to delete it. We
        may ask you to confirm it is your account first.
      </p>

      <h2 id="what-is-kept">What is kept after deletion</h2>
      {kept?.body}
      <p>
        This is section 10 of the <Link href={href}>Privacy Policy</Link>.
      </p>
    </Doc>
  );
}

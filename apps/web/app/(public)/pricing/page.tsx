import type { Metadata } from "next";
import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { CTA } from "@/components/pages/welcome/cta";
import { FAQ } from "@/components/pages/welcome/faq";
import { Footer } from "@/components/pages/welcome/footer";
import { Header } from "@/components/pages/welcome/header";
import { Pricing } from "@/components/pages/welcome/pricing";
import { TrustStrip } from "@/components/pages/welcome/trust-strip";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { fetchPublicPlans } from "@/components/pages/public/public-plans";
import { cookies } from "next/headers";

const description =
  "Undangon is free to create and publish invitations. Paid plans lift the limits and drop the badge — activated manually once a transfer is confirmed.";

export const metadata: Metadata = {
  title: "Pricing",
  description,
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    title: "Pricing · Undangon",
    description,
    url: `${SITE_URL}/pricing`,
    siteName: "Undangon",
    type: "website",
  },
};

export default async function PricingPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  // The price list is data now, read anonymously through `GET /plans/public`.
  const plans = await fetchPublicPlans();
  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={!!token?.value} />
      <Pricing plans={plans} />
      <TrustStrip />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

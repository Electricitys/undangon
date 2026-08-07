import type { Metadata } from "next";
import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { Audiences } from "@/components/pages/welcome/audiences";
import { CampaignBand } from "@/components/pages/welcome/campaign-band";
import { Capabilities } from "@/components/pages/welcome/capabilities";
import { CTA } from "@/components/pages/welcome/cta";
import { FAQ } from "@/components/pages/welcome/faq";
import { Features } from "@/components/pages/welcome/features";
import { Footer } from "@/components/pages/welcome/footer";
import { ForDesigners } from "@/components/pages/welcome/for-designers";
import { Header } from "@/components/pages/welcome/header";
import { Hero } from "@/components/pages/welcome/hero";
import { HowItWorksSection } from "@/components/pages/welcome/how-it-works-section";
import { LogoCloud } from "@/components/pages/welcome/logo-cloud";
import { Specs } from "@/components/pages/welcome/specs";
import { Testimonials } from "@/components/pages/welcome/testimonials";
import { TransparencySection } from "@/components/pages/welcome/transparency";
import { TrustStrip } from "@/components/pages/welcome/trust-strip";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { cookies } from "next/headers";

const description =
  "Design, personalise and publish digital invitations in your browser. Free to start, no app for your guests, and a real editor for designers who want one.";

export const metadata: Metadata = {
  title: "Digital invitations made simple",
  description,
  alternates: { canonical: `${SITE_URL}/welcome` },
  openGraph: {
    title: "Undangon — Digital invitations made simple",
    description,
    url: `${SITE_URL}/welcome`,
    siteName: "Undangon",
    type: "website",
  },
};

export default async function WelcomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={!!token?.value} />

      {/* Why you'd care */}
      <Hero />
      <LogoCloud />

      {/* What it actually does */}
      <Capabilities />
      <CampaignBand />
      <HowItWorksSection />

      {/* Who it's for */}
      <Audiences />
      <ForDesigners />

      {/* Objections, in order: practical, then commercial, then compliance */}
      <Specs />
      <Features />
      <TransparencySection />
      <TrustStrip />

      {/* Proof and close */}
      <Testimonials />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

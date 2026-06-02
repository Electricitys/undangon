import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { CampaignBand } from "@/components/pages/welcome/campaign-band";
import { CTA } from "@/components/pages/welcome/cta";
import { FAQ } from "@/components/pages/welcome/faq";
import { Features } from "@/components/pages/welcome/features";
import { Footer } from "@/components/pages/welcome/footer";
import { Header } from "@/components/pages/welcome/header";
import { Hero } from "@/components/pages/welcome/hero";
import { HowItWorksSection } from "@/components/pages/welcome/how-it-works-section";
import { LogoCloud } from "@/components/pages/welcome/logo-cloud";
import { Testimonials } from "@/components/pages/welcome/testimonials";
import { TransparencySection } from "@/components/pages/welcome/transparency";
import { cookies } from "next/headers";

export default async function WelcomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={!!token?.value} />
      <Hero />
      <LogoCloud />
      <Features />
      <CampaignBand />
      {/* <HowItWorks /> */}
      <HowItWorksSection />
      <TransparencySection />
      {/* <Pricing /> */}
      <Testimonials />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { CTA } from "@/components/pages/welcome/cta";
import { FAQ } from "@/components/pages/welcome/faq";
import { Footer } from "@/components/pages/welcome/footer";
import { Header } from "@/components/pages/welcome/header";
import { Pricing } from "@/components/pages/welcome/pricing";
import { cookies } from "next/headers";

export default async function PricingPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={!!token?.value} />
      <Pricing />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

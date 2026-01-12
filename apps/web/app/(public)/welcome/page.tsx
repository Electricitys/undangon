import { Header } from "@/components/pages/welcome/header";
import { Hero } from "@/components/pages/welcome/hero";
import { LogoCloud } from "@/components/pages/welcome/logo-cloud";

export default function WelcomePage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <Hero />
      <LogoCloud />
    </div>
  );
}

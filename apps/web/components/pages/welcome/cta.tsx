import { Button } from "@repo/ui/components/ui/button";
import { ArrowRightIcon, RibbonIcon } from "lucide-react";

export function CTA() {
  return (
    <section className="py-20 md:py-32 bg-primary">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="text-3xl md:text-5xl font-bold text-primary-foreground mb-6 text-balance">
          Contribute to Sustainability
        </h2>
        <p className="text-lg text-primary-foreground/80 mb-10 max-w-2xl mx-auto text-pretty">
          Every action counts. By contributing to sustainability, you help us
          keep our platform free and accessible for all. Together, we&apos;re
          building a greener future without barriers.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button
            size="lg"
            className="bg-primary-foreground text-primary hover:bg-primary-foreground/90 rounded-full px-8 py-6 text-base font-medium"
          >
            Help Us Stay Free
            <RibbonIcon className="w-5 h-5 ml-2" />
          </Button>
        </div>
        <p className="text-sm text-primary-foreground/60 mt-6">
          No investors. No hidden agendas. Just a product built with honesty.
        </p>
      </div>
    </section>
  );
}

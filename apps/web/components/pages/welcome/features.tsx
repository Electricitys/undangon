import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@repo/ui/components/ui/carousel";
import {
  Heart,
  Shield,
  Clock,
  Smartphone,
  Calendar,
  MessageCircle,
} from "lucide-react";

const features = [
  {
    icon: Heart,
    title: "Freedom to Create",
    description:
      "Create and share invitations without limits, paywalls, or feature locks.",
    punchline: "Your creativity should never depend on a credit card.",
  },
  {
    icon: Shield,
    title: "Fair & Transparent",
    description: "You decide if and when to support — no pressure, no guilt.",
    punchline: "Use it freely. Support it honestly.",
  },
  {
    icon: Shield,
    title: "Built for Community",
    description:
      "Your support helps keep Undangon accessible for students, families, and communities.",
    punchline: "When you support, others benefit too.",
  },
  {
    icon: Shield,
    title: "Sustainable by Design",
    description: "A platform designed to grow responsibly, not aggressively.",
    punchline: "Slow growth. Long-term trust.",
  },
];

export function Features() {
  return (
    <section id="features" className="dark py-20 md:py-32 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          {/* <div className="inline-flex items-center gap-2 mb-4">
            <Badge
              variant={"outline"}
              className="text-sm px-4 rounded-full uppercase tracking-wider text-muted-foreground font-medium"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
              Features
            </Badge>
          </div> */}
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            Undangon is free because we believe everyone deserves access to
            beautiful invitations.
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            Instead of forcing subscriptions or hiding features, we rely on
            voluntary support from users who find value in our platform. If this
            tool helps you, supporting us helps keep it alive for everyone.
          </p>
        </div>
      </div>
      {/* Features Grid */}
      <Carousel
        opts={{
          align: "center",
        }}
      >
        <div className="max-w-7xl mx-auto pb-7 px-4 sm:px-6 lg:px-8">
          <CarouselPrevious className="relative inset-[unset] translate-none size-12 mr-2" />
          <CarouselNext className="relative inset-[unset]  translate-none size-12" />
        </div>
        <CarouselContent className="px-[calc(50%_-_608px)]">
          {features.map((feature, index) => (
            <CarouselItem
              key={index}
              className="md:basis-1/2 lg:basis-1/2 px-4"
            >
              <div className="group p-8 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300">
                <AspectRatio ratio={4 / 3}>
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-colors">
                    <feature.icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="text-xl font-semibold text-foreground mb-3">
                    {feature.title}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    {feature.punchline}
                  </p>
                </AspectRatio>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </section>
  );
}

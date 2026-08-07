import {
  Blocks,
  FormInput,
  Globe,
  History,
  ImageIcon,
  Link2,
  Music4,
  Type,
  Users,
} from "lucide-react";

/**
 * The "what you actually get" grid. Deliberately concrete: every item here
 * maps to something that exists in the product today, so a visitor can decide
 * without signing up first. Anything not yet built belongs on the roadmap, not
 * on this page.
 */
const capabilities = [
  {
    icon: Blocks,
    title: "Visual drag-and-drop editor",
    description:
      "Build the page itself — sections, grids, headings, images, video and maps. Move a block, see it move. No code, no template lock-in.",
  },
  {
    icon: FormInput,
    title: "Fill-in-the-blanks content form",
    description:
      "Don't want to design? The designer declares the fields — names, date, venue, photos — and you fill a plain form. The design updates itself.",
  },
  {
    icon: Type,
    title: "Hundreds of open-source fonts",
    description:
      "A searchable font picker backed by the Fontsource catalog, with live previews. Pick a typeface, and it loads on the published page too.",
  },
  {
    icon: ImageIcon,
    title: "Your own asset library",
    description:
      "Upload photos once and reuse them across invitations. Assets are scoped: private to you, shared with your team, or from the curated platform library.",
  },
  {
    icon: Music4,
    title: "Cover screen and background music",
    description:
      "The full wedding-invitation experience — an opening cover that greets the guest by name, and music that starts when they choose to play it.",
  },
  {
    icon: Link2,
    title: "A real link, published instantly",
    description:
      "Publishing renders your invitation server-side at your own slug. It opens fast on a phone, works without an app, and unpublishes just as quickly.",
  },
  {
    icon: History,
    title: "Drafts and version history",
    description:
      "Edit safely. Your work saves as a draft until you publish, and the last ten versions of every document are kept so a bad edit is never final.",
  },
  {
    icon: Users,
    title: "Team spaces",
    description:
      "Work alone in your personal space, or invite people into a shared team. Organisers running many events keep each one in the right place.",
  },
  {
    icon: Globe,
    title: "Template catalog by occasion",
    description:
      "Wedding, engagement, birthday, baby and aqiqah, graduation, thanksgiving, corporate. Start from a designer's work and make it yours.",
  },
];

export function Capabilities() {
  return (
    <section id="capabilities" className="py-20 md:py-32 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">
            What&apos;s in the box
          </p>
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            Everything an invitation needs, and nothing it doesn&apos;t
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            Two ways to work, one result. Designers get a real editor; everyone
            else gets a form. Both publish the same page.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {capabilities.map((capability) => (
            <div
              key={capability.title}
              className="group p-8 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-colors">
                <capability.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-3 text-balance">
                {capability.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed text-pretty">
                {capability.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

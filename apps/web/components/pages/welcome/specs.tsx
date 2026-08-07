/**
 * The plain-facts block. Every marketing page makes claims; this one answers
 * the questions a careful buyer actually asks before signing up, in a form
 * they can scan in fifteen seconds.
 *
 * Keep it honest — a "no" here builds more trust than a vague yes.
 */
const specs: { question: string; answer: string; detail?: string }[] = [
  {
    question: "Does my guest need an app?",
    answer: "No",
    detail:
      "An invitation is a web page. It opens in whatever browser they already have.",
  },
  {
    question: "How many guests can open it?",
    answer: "No limit",
    detail:
      "Pages are rendered on the server and served as static HTML — a hundred guests or ten thousand costs the same.",
  },
  {
    question: "Does it work on a phone?",
    answer: "Built for it",
    detail:
      "Most invitations are opened on a phone in a chat app, so that's the case the renderer is tuned for.",
  },
  {
    question: "Can I edit after sending the link?",
    answer: "Yes",
    detail:
      "Publish again and the same link shows the update. Guests don't need a new link.",
  },
  {
    question: "Can I take it down?",
    answer: "Instantly",
    detail:
      "Unpublishing removes the page. Copies already saved by others are beyond anyone's reach — see the privacy policy.",
  },
  {
    question: "Who can see an unpublished invitation?",
    answer: "Only your space",
    detail:
      "Drafts are private to you or your team. Access is checked on the server for every request.",
  },
  {
    question: "Do you show ads on my invitation?",
    answer: "Never",
    detail: "No ads, no tracking pixels, no analytics on your guests.",
  },
  {
    question: "Who owns what I make?",
    answer: "You do",
    detail:
      "We take only the licence needed to host and display it, and it ends when you delete it.",
  },
];

export function Specs() {
  return (
    <section id="specs" className="py-20 md:py-32 bg-accent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">
            Straight answers
          </p>
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            The questions people ask before signing up
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            Answered here so you don&apos;t have to create an account to find
            out.
          </p>
        </div>

        <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-2xl overflow-hidden border border-border">
          {specs.map((spec) => (
            <div key={spec.question} className="bg-card p-6 flex flex-col">
              <dt className="text-sm text-muted-foreground mb-2 text-pretty">
                {spec.question}
              </dt>
              <dd className="text-xl font-semibold text-foreground mb-3">
                {spec.answer}
              </dd>
              {spec.detail && (
                <p className="text-sm text-muted-foreground leading-relaxed mt-auto text-pretty">
                  {spec.detail}
                </p>
              )}
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";

/**
 * Grouped so the list scans: getting started first, then the money questions,
 * then the ones people are quietly worried about. Answers that touch a legal
 * commitment link to the document that actually makes it — an FAQ answer is
 * not a policy.
 */
const faqs = [
  // — Getting started
  {
    question: "Do I need design skills to make an invitation?",
    answer:
      "No. Pick a template and you get a plain form of exactly the fields its designer set up — names, date, venue, photos. Fill it in and the design updates itself. The full drag-and-drop editor is there if you want it, but you never have to open it.",
  },
  {
    question: "How long does it take?",
    answer:
      "Most people go from choosing a template to a shareable link in an evening. Editing afterwards is unlimited, and the link doesn't change when you do.",
  },
  {
    question: "Do my guests need to install anything?",
    answer:
      "No. An invitation is a web page. It opens in whatever browser your guests already have, on any phone, straight from a chat message.",
  },
  {
    question: "Can I change details after I've sent the link out?",
    answer:
      "Yes. Edit and publish again — the same link shows the update. Your work saves as a draft until you publish, and the last ten versions of every invitation are kept, so a bad edit is never permanent.",
  },
  // — Money
  {
    question: "Is Undangon really free?",
    answer:
      "Yes. Creating, customising and publishing an invitation costs nothing today, and there is no card to enter. Paid plans and paid templates are planned but not yet live.",
  },
  {
    question: "What will Pro add, and will my free invitation stop working?",
    answer:
      "Pro will unlock premium templates, deeper customisation and creator tools. Invitations you publish on the free plan stay published and keep working — we will not hold a live event page hostage to an upgrade.",
  },
  {
    question: "Why charge at all?",
    answer:
      "Hosting, development and design work cost money, and the alternative funding model is advertising and selling data — which would mean putting trackers on your guests. Paid plans are how the platform stays free of that.",
  },
  // — The quiet worries
  {
    question: "Who can see my invitation before I publish it?",
    answer:
      "Only you, or the team space you're working in. Drafts are private and access is checked on the server for every request. Once you publish, anyone with the link can open it without signing in — so treat a published invitation as a public web page.",
    href: "/privacy-policy#publishing",
    hrefLabel: "How publishing affects privacy",
  },
  {
    question: "Do you track my guests?",
    answer:
      "No. There is no analytics, no advertising pixel and no tracking cookie anywhere on Undangon — including on published invitations. We set two cookies, both strictly necessary to keep you signed in and in the right workspace.",
    href: "/cookie-policy",
    hrefLabel: "Every cookie we set",
  },
  {
    question: "Who owns the invitation I make?",
    answer:
      "You do. We take only the licence needed to host, back up and display it, and that ends when you delete it. We won't use your invitation to advertise Undangon without asking you first.",
    href: "/terms-of-service#your-content",
    hrefLabel: "Read the content terms",
  },
  {
    question: "What happens to my data if I leave?",
    answer:
      "Delete your account and your invitations, templates and uploads go with it — removed from live systems within 30 days and out of backups as they age out of a 35-day cycle. You can export your data before you go.",
    href: "/privacy-policy#retention",
    hrefLabel: "Full retention schedule",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-20 md:py-32 bg-background">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            Got questions?
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            The ones we get asked most, answered properly. Anything legal or
            data-related is covered in full under{" "}
            <Link
              href="/legal"
              className="text-primary underline underline-offset-2 hover:no-underline"
            >
              Legal &amp; Trust
            </Link>
            .
          </p>
        </div>

        {/* FAQ Items */}
        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <div
              key={index}
              className="border border-border rounded-xl overflow-hidden bg-card"
            >
              <button
                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                className="w-full flex items-center justify-between p-6 text-left"
              >
                <span className="text-lg font-medium text-foreground pr-4">
                  {faq.question}
                </span>
                <ChevronDown
                  className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform duration-200 ${
                    openIndex === index ? "rotate-180" : ""
                  }`}
                />
              </button>
              <div
                className={`overflow-hidden transition-all duration-200 ${
                  /* Generous ceiling — the longer answers clip at max-h-96 on a phone. */
                  openIndex === index ? "max-h-[36rem]" : "max-h-0"
                }`}
              >
                <div className="px-6 pb-6">
                  <p className="text-muted-foreground leading-relaxed text-pretty">
                    {faq.answer}
                  </p>
                  {faq.href && (
                    <Link
                      href={faq.href}
                      className="inline-flex items-center gap-2 mt-4 text-sm text-primary font-medium hover:gap-3 transition-all"
                    >
                      {faq.hrefLabel}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

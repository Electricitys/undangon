import Link from "next/link";
import { UndangonLogo } from "./header";
import {
  legalDocsByGroup,
  LEGAL_DOCUMENTS,
} from "@/components/pages/legal/documents";

type FooterLink = { label: string; href: string };

/**
 * The legal and trust columns are generated from the document registry rather
 * than hand-listed. A hand-listed footer is how `/temrs-of-service` shipped as
 * a dead link — the registry makes that class of typo unrepresentable.
 */
const legalLinks: FooterLink[] = legalDocsByGroup("legal").map((doc) => ({
  label: doc.title,
  href: `/${doc.slug}`,
}));

const trustLinks: FooterLink[] = legalDocsByGroup("trust").map((doc) => ({
  label: doc.title,
  href: `/${doc.slug}`,
}));

const FOOTER_LISTS: { label: string; items: FooterLink[] }[] = [
  {
    label: "Product",
    items: [
      { label: "Features", href: "/welcome#features" },
      { label: "How it works", href: "/welcome#how-it-works" },
      { label: "Template catalog", href: "/catalog" },
      { label: "For designers", href: "/welcome#designers" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    label: "Get started",
    items: [
      { label: "Create an account", href: "/register" },
      { label: "Log in", href: "/login" },
      { label: "FAQ", href: "/welcome#faq" },
      { label: "Why Pro exists", href: "/welcome#transparency" },
    ],
  },
  {
    label: "Trust",
    items: [...trustLinks, { label: "All documents", href: "/legal" }],
  },
  {
    label: "Legal",
    items: legalLinks,
  },
];

/** Only links to a real destination appear — a placeholder `#` is worse than nothing. */
const SOCIAL_LINKS = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/undang.on/",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z",
  },
];

export function Footer() {
  return (
    <footer className="bg-foreground text-background py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8 mb-12">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <UndangonLogo />
              <span className="font-semibold text-xl">Undangon</span>
            </div>
            <p className="text-background/60 text-sm mb-4">
              Undangon — invitations made simple, fair, and accessible.
            </p>
            <div className="flex gap-4">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="text-background/60 hover:text-background transition-colors"
                >
                  <svg
                    className="w-5 h-5"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d={social.path} />
                  </svg>
                </a>
              ))}
            </div>
          </div>

          {FOOTER_LISTS.map(({ label, items }) => (
            <div key={label}>
              <h4 className="font-semibold mb-4">{label}</h4>
              <ul className="space-y-3 text-sm">
                {items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-background/60 hover:text-background transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom */}
        <div className="pt-8 border-t border-background/10 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-background/60">
            © {new Date().getFullYear()} Undangon. All rights reserved.
          </p>
          <p className="text-sm text-background/60">
            Made with ❤️ in Manado, Indonesia
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Re-exported so a future footer variant can reuse the same source of truth. */
export { LEGAL_DOCUMENTS };

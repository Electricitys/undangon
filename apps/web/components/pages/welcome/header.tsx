"use client";

import { useState } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { Menu, X } from "lucide-react";
import Link from "next/link";

/**
 * Absolute hrefs, not bare `#features`. The header renders on the legal pages
 * and the pricing page too, where a fragment-only link scrolls to nothing.
 */
const NAV_LINKS = [
  { label: "Marketplace", href: "/marketplace" },
  { label: "Features", href: "/welcome#features" },
  { label: "How it works", href: "/welcome#how-it-works" },
  { label: "For designers", href: "/welcome#designers" },
  { label: "Pricing", href: "/pricing" },
  { label: "FAQ", href: "/welcome#faq" },
];

export function Header({ isAuth = false }: { isAuth?: boolean }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href={"/"} className="flex items-center gap-2">
            <UndangonLogo />
            <span className="font-semibold text-foreground text-xl">
              Undangon
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* CTA Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Button variant="ghost" asChild className="text-sm font-medium">
              {isAuth ? (
                <Link href="/dashboard">Dashboard</Link>
              ) : (
                <Link href="/login">Log in</Link>
              )}
            </Button>
            <Button
              asChild
              className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-full px-5 text-sm font-medium"
            >
              {isAuth ? (
                <Link href="/dashboard">Create Invitation</Link>
              ) : (
                <Link href="/register">Get started</Link>
              )}
            </Button>
          </div>

          {/* Mobile menu button */}
          <button
            className="md:hidden p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-border">
            <nav className="flex flex-col gap-4">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  {link.label}
                </Link>
              ))}
              <div className="flex flex-col gap-2 pt-4">
                {/* These were unlinked buttons — tapping them did nothing. */}
                <Button variant="ghost" asChild className="justify-start">
                  {isAuth ? (
                    <Link href="/dashboard">Dashboard</Link>
                  ) : (
                    <Link href="/login">Log in</Link>
                  )}
                </Button>
                <Button
                  asChild
                  className="bg-primary text-primary-foreground rounded-full"
                >
                  {isAuth ? (
                    <Link href="/dashboard">Create Invitation</Link>
                  ) : (
                    <Link href="/register">Get started</Link>
                  )}
                </Button>
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}

export function UndangonLogo() {
  return (
    <div>
      <img className="size-10" src={"/logo.svg"} alt="" aria-hidden="true" />
    </div>
  );
}

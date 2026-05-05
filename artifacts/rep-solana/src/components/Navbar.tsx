import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { Sparkles, ShieldCheck, Trophy, Menu, X } from "lucide-react";

export function Navbar() {
  const [loc] = useLocation();
  const { connected, publicKey } = useWallet();
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  const navLinkClass = (active: boolean) =>
    `flex items-center gap-1.5 px-3 py-2 rounded-md text-sm transition-colors ${
      active
        ? "text-foreground bg-muted/60"
        : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
    }`;

  const contactsClass =
    "flex items-center gap-1.5 px-3 py-2 rounded-md text-sm transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/40";

  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/60 border-b border-border/60">
      {/* ── Main bar ──────────────────────────────────────────────────── */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link href="/" onClick={close} className="flex items-center gap-2 group">
          <div className="relative w-8 h-8 rounded-lg bg-gradient-solana flex items-center justify-center font-bold text-white text-sm shadow-lg group-hover:scale-105 transition-transform">
            R
            <span className="absolute inset-0 rounded-lg bg-gradient-solana blur opacity-40 group-hover:opacity-60 transition-opacity -z-10" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="font-bold text-sm">RepSolana</span>
            <span className="text-[10px] text-muted-foreground tracking-wider uppercase">
              Reputation Passport
            </span>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1 text-sm">
          <Link href="/" className={navLinkClass(loc === "/")}>
            Home
          </Link>
          {connected && (
            <Link href="/dashboard" className={navLinkClass(loc === "/dashboard")}>
              Dashboard
            </Link>
          )}
          {connected && publicKey && (
            <Link
              href={`/p/${publicKey.toBase58()}`}
              className={navLinkClass(loc.startsWith("/p/"))}
            >
              <Sparkles className="w-3.5 h-3.5" />
              My Passport
            </Link>
          )}
          <Link href="/leaderboard" className={navLinkClass(loc === "/leaderboard")}>
            <Trophy className="w-3.5 h-3.5" />
            Leaderboard
          </Link>
          <Link href="/verify" className={navLinkClass(loc.startsWith("/verify"))}>
            <ShieldCheck className="w-3.5 h-3.5" />
            Verify
          </Link>
          <a href="#contacts" className={contactsClass}>
            Contacts
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <WalletConnectButton />
          {/* Hamburger — mobile only */}
          <button
            className="md:hidden p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* ── Mobile dropdown ────────────────────────────────────────────── */}
      {mobileOpen && (
        <nav className="md:hidden border-t border-border/60 bg-background/95 backdrop-blur-xl px-4 py-3 space-y-1">
          <Link href="/" onClick={close} className={navLinkClass(loc === "/")}>
            Home
          </Link>
          {connected && (
            <Link
              href="/dashboard"
              onClick={close}
              className={navLinkClass(loc === "/dashboard")}
            >
              Dashboard
            </Link>
          )}
          {connected && publicKey && (
            <Link
              href={`/p/${publicKey.toBase58()}`}
              onClick={close}
              className={navLinkClass(loc.startsWith("/p/"))}
            >
              <Sparkles className="w-4 h-4" />
              My Passport
            </Link>
          )}
          <Link
            href="/leaderboard"
            onClick={close}
            className={navLinkClass(loc === "/leaderboard")}
          >
            <Trophy className="w-4 h-4" />
            Leaderboard
          </Link>
          <Link
            href="/verify"
            onClick={close}
            className={navLinkClass(loc.startsWith("/verify"))}
          >
            <ShieldCheck className="w-4 h-4" />
            Verify
          </Link>
          <a
            href="#contacts"
            onClick={close}
            className={contactsClass}
          >
            Contacts
          </a>
        </nav>
      )}
    </header>
  );
}
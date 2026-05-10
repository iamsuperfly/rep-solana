import { Github, Mail, Send } from "lucide-react";

function XIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.912-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.492c-1.53-.69-3.17-1.2-4.885-1.49a.075.075 0 0 0-.079.036c-.21.369-.444.85-.608 1.23a18.566 18.566 0 0 0-5.487 0 12.36 12.36 0 0 0-.617-1.23A.077.077 0 0 0 8.562 3c-1.714.29-3.354.8-4.885 1.491a.07.07 0 0 0-.032.027C.533 9.093-.32 13.555.099 17.961a.08.08 0 0 0 .031.055 20.03 20.03 0 0 0 5.993 2.98.078.078 0 0 0 .084-.026c.462-.62.874-1.275 1.226-1.963.021-.04.001-.088-.041-.104a13.201 13.201 0 0 1-1.872-.878.075.075 0 0 1-.008-.125c.126-.093.252-.19.372-.287a.075.075 0 0 1 .078-.01c3.927 1.764 8.18 1.764 12.061 0a.075.075 0 0 1 .079.009c.12.098.245.195.372.288a.075.075 0 0 1-.006.125c-.598.344-1.22.635-1.873.877a.075.075 0 0 0-.041.105c.36.687.772 1.341 1.225 1.962a.077.077 0 0 0 .084.028 19.963 19.963 0 0 0 6.002-2.981.076.076 0 0 0 .032-.054c.5-5.094-.838-9.52-3.549-13.442a.06.06 0 0 0-.031-.028zM8.02 15.278c-1.182 0-2.157-1.069-2.157-2.38 0-1.312.956-2.38 2.157-2.38 1.21 0 2.176 1.077 2.157 2.38 0 1.312-.956 2.38-2.157 2.38zm7.975 0c-1.183 0-2.157-1.069-2.157-2.38 0-1.312.955-2.38 2.157-2.38 1.21 0 2.176 1.077 2.157 2.38 0 1.312-.946 2.38-2.157 2.38z" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer id="contacts" className="border-t border-border/60 bg-background/80 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-10">

          {/* ── Branding ──────────────────────────────────────────────── */}
          <div className="space-y-2">
            <div className="font-semibold text-sm">RepSolana</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Soulbound reputation passports on Solana.<br />
              Built for the Colosseum Frontier Hackathon.
            </p>
            <p className="text-xs text-muted-foreground pt-1">
              Built by{" "}
              <a
                href="https://x.com/killsh0tx"
                target="_blank"
                rel="noreferrer"
                className="text-foreground hover:text-secondary transition-colors font-semibold"
              >
                Superfly
              </a>
            </p>
          </div>

          {/* ── Contacts ──────────────────────────────────────────────── */}
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Contacts
            </div>
            <div className="flex flex-col gap-2.5">
              <ContactLink href="https://github.com/iamsuperfly" icon={<Github className="w-4 h-4" />} label="GitHub" />
              <ContactLink href="https://x.com/killsh0tx" icon={<XIcon className="w-4 h-4" />} label="@killsh0tx" />
              <ContactLink href="https://discord.com/users/iamsuperflly" icon={<DiscordIcon className="w-4 h-4" />} label="Discord" />
              <ContactLink href="https://t.me/iamsuperflly" icon={<Send className="w-4 h-4" />} label="Telegram" />
              <ContactLink href="mailto:sendamailtosuperfly@gmail.com" icon={<Mail className="w-4 h-4" />} label="Email" external={false} />
            </div>
          </div>

          {/* ── Resources ─────────────────────────────────────────────── */}
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Built with
            </div>
            <ul className="text-xs text-muted-foreground space-y-1.5">
              {[
                { dot: "secondary", text: "Helius RPC & DAS API" },
                { dot: "primary", text: "Metaplex Bubblegum V2" },
                { dot: "accent", text: "Solana Web3.js" },
                { dot: "muted-foreground", text: "React + Vite + TypeScript" },
                { dot: "muted-foreground", text: "shadcn/ui + Tailwind CSS" },
                { dot: "muted-foreground", text: "TanStack Query" },
              ].map(({ dot, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: `hsl(var(--${dot}))` }}
                  />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-border/40 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>© 2026 RepSolana · MIT License</span>
          <span>Solana Mainnet &amp; Devnet · Powered by Helius</span>
        </div>
      </div>
    </footer>
  );
}

function ContactLink({
  href,
  icon,
  label,
  external = true,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors group"
    >
      <span className="text-muted-foreground group-hover:text-secondary transition-colors">{icon}</span>
      {label}
    </a>
  );
}

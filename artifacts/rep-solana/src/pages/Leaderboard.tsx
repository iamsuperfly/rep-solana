/**
 * Public leaderboard — /leaderboard
 * No wallet connection required. Anyone can share this URL.
 *
 * Reads live data from DAS getAssetsByGroup on the official collection.
 * Shows all passport holders sorted by score, with tier and endorsement weight.
 */
import { useOnChainLeaderboard } from "@/hooks/use-leaderboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { shortAddress } from "@/lib/format";
import {
  Trophy, Radio, RefreshCcw, Loader2, Heart,
  ExternalLink, ShieldAlert, Copy, Check,
} from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { useWallet } from "@solana/wallet-adapter-react";
import { OFFICIAL_COLLECTION_MINT, OFFICIAL_MERKLE_TREE } from "@/lib/bubblegum";
import { useToast } from "@/hooks/use-toast";

const MEDALS = ["🥇", "🥈", "🥉"];

export function LeaderboardPage() {
  const { publicKey } = useWallet();
  const myAddress = publicKey?.toBase58() ?? null;
  const { entries, loading, isOnChain, error, reload } = useOnChainLeaderboard();
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const myRank = myAddress ? entries.findIndex((e) => e.address === myAddress) + 1 : 0;

  function copyLink() {
    navigator.clipboard.writeText(`${window.location.origin}/leaderboard`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    toast({ title: "Leaderboard link copied" });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground flex items-center gap-2">
            <Radio className="w-3 h-3 text-secondary" />
            {isOnChain ? "Live on-chain · Official collection" : "On-chain leaderboard"}
          </div>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold flex items-center gap-3">
            <Trophy className="w-8 h-8 text-secondary" />
            Leaderboard
          </h1>
          {isOnChain && (
            <p className="mt-1 text-xs text-muted-foreground">
              Ranking {entries.length} passport{entries.length !== 1 ? "s" : ""} in the official RepSolana collection
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={reload} disabled={loading} className="gap-2">
            <RefreshCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={copyLink} className="gap-2">
            {copied ? <Check className="w-3.5 h-3.5 text-secondary" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Share"}
          </Button>
        </div>
      </div>

      {/* ── My rank callout ─────────────────────────────────────────────── */}
      {myRank > 0 && isOnChain && (
        <Card className="border-secondary/40 bg-secondary/5">
          <CardContent className="py-3 px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold text-secondary">#{myRank}</span>
              <div>
                <div className="text-sm font-semibold">Your rank</div>
                <div className="text-xs text-muted-foreground">Score {entries[myRank - 1]?.score}</div>
              </div>
            </div>
            <Link href="/dashboard">
              <Button size="sm" variant="outline" className="gap-2 text-xs border-secondary/40">
                Go to dashboard
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* ── No DAS / error states ─────────────────────────────────────── */}
      {!isOnChain && !loading && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="py-6 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 mx-auto text-amber-400" />
            <p className="text-sm font-medium text-amber-300">Helius RPC not configured</p>
            <p className="text-xs text-muted-foreground">
              Set <code className="font-mono bg-muted px-1 py-0.5 rounded">VITE_HELIUS_API_KEY</code> to load the live leaderboard.
            </p>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </CardContent>
        </Card>
      )}

      {/* ── Loading skeleton ──────────────────────────────────────────── */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[72px] rounded-xl" />
          ))}
        </div>
      )}

      {/* ── Leaderboard rows ─────────────────────────────────────────── */}
      {!loading && isOnChain && entries.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Trophy className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No passports minted yet — be the first!</p>
            <Link href="/dashboard">
              <Button className="mt-4 bg-gradient-solana text-white border-0 gap-2">
                Mint your passport
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {!loading && isOnChain && entries.length > 0 && (
        <div className="space-y-2">
          {entries.map((entry, index) => {
            const isMe = entry.address === myAddress;
            const medal = MEDALS[index] ?? null;
            return (
              <Card
                key={entry.address}
                className={`transition-colors ${isMe ? "border-secondary/50 bg-secondary/5" : "border-border/60 hover:border-border"}`}
              >
                <CardContent className="p-4 flex items-center gap-4">
                  {/* Rank */}
                  <div className="w-10 text-center shrink-0">
                    {medal ? (
                      <span className="text-2xl">{medal}</span>
                    ) : (
                      <span className="text-lg font-bold text-muted-foreground tabular-nums">#{index + 1}</span>
                    )}
                  </div>

                  {/* Identity + tier */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={`/p/${entry.address}`}
                        className={`font-mono text-sm font-semibold hover:text-secondary transition-colors ${isMe ? "text-secondary" : ""}`}
                      >
                        {isMe ? "You" : shortAddress(entry.address, 6, 6)}
                      </a>
                      {isMe && (
                        <span className="text-[10px] border border-secondary/50 text-secondary rounded-full px-1.5 py-0.5">you</span>
                      )}
                      {entry.tier && (
                        <span className="text-[10px] border border-border/60 text-muted-foreground rounded-full px-1.5 py-0.5">
                          {entry.tier}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground tabular-nums">{entry.score} pts</span>
                      {entry.endorsementWeight > 0 && (
                        <span className="flex items-center gap-1 text-secondary">
                          <Heart className="w-3 h-3" />
                          {entry.endorsementWeight} endorsement wt
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="shrink-0 flex items-center gap-2">
                    <Link href={`/p/${entry.address}`}>
                      <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                        <ExternalLink className="w-3 h-3" />
                        Profile
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Collection info footer ───────────────────────────────────── */}
      {isOnChain && (
        <Card className="border-border/40 bg-card/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
              Official collection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0">
            <FooterField label="Collection mint" value={OFFICIAL_COLLECTION_MINT}
              href={`https://explorer.solana.com/address/${OFFICIAL_COLLECTION_MINT}?cluster=devnet`} />
            <FooterField label="Active tree" value={OFFICIAL_MERKLE_TREE}
              href={`https://explorer.solana.com/address/${OFFICIAL_MERKLE_TREE}?cluster=devnet`} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function FooterField({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-muted-foreground uppercase tracking-wider shrink-0">{label}</span>
      <a href={href} target="_blank" rel="noreferrer"
        className="font-mono text-[11px] text-muted-foreground hover:text-secondary inline-flex items-center gap-1 truncate">
        <span className="truncate">{value}</span>
        <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
      </a>
    </div>
  );
}
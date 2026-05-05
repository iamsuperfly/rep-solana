import type { ReputationProfile } from "./solana";
import { scoreTier } from "./passport";

export interface OnChainMetadataAttribute {
  trait_type: string;
  value: string | number;
}

export interface OnChainPassportMetadata {
  name: string;
  symbol: string;
  description: string;
  image: string;
  external_url: string;
  attributes: OnChainMetadataAttribute[];
  properties: {
    category: "image";
    creators: { address: string; share: number }[];
    files: { uri: string; type: string }[];
  };
  repsolana: {
    version: "2.0";
    standard: "metaplex-bubblegum-v2-soulbound";
    address: string;
    score: number;
    tier: string;
    badges: string[];
    breakdown: { label: string; value: number; max: number; detail: string }[];
    activitySummary: {
      walletAgeDays: number;
      totalTxs: number;
      successRate: number;
      defi: number;
      staking: number;
      nft: number;
      uniqueProgramCount: number;
      solBalance: number;
    };
    issuedAt: number;
    soulbound: true;
    collectionMint: string;
    merkleTree: string;
  };
}

export function buildOnChainMetadata(
  profile: ReputationProfile,
  ctx: { collectionMint: string; merkleTree: string },
): OnChainPassportMetadata {
  const tier = scoreTier(profile.score.total).label;
  const earnedBadges = profile.badges.filter((b) => b.earned).map((b) => b.label);
  const successRate =
    profile.stats.totalTxs > 0
      ? profile.stats.successTxs / profile.stats.totalTxs
      : 0;

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://rep-solana.vercel.app";
  const imageUrl = `${origin}/passport.png`;

  const onChainName = `RepSolana #${profile.score.total} · ${tier}`;

  // Endorsement weight — bake it as a first-class attribute so the
  // leaderboard can read it from DAS without fetching the full JSON.
  const endorsementComponent = profile.score.components?.find((c) =>
    /endors/i.test(c.label),
  );
  const endorsementWeight = endorsementComponent?.value ?? 0;

  return {
    name: onChainName,
    symbol: "REPSOL",
    description:
      "Soulbound, compressed reputation passport on Solana. " +
      "Score, badges and activity claims are derived live from on-chain " +
      "history at mint time. Non-transferable: enforced via Metaplex " +
      "Bubblegum V2 + Core PermanentFreezeDelegate.",
    image: imageUrl,
    external_url: `${origin}/p/${profile.address}`,
    attributes: [
      { trait_type: "Score", value: profile.score.total },
      { trait_type: "Tier", value: tier },
      { trait_type: "Endorsement Weight", value: endorsementWeight },
      { trait_type: "Wallet Age (days)", value: Math.round(profile.stats.walletAgeDays) },
      { trait_type: "Total Txs", value: profile.stats.totalTxs },
      { trait_type: "Success Rate", value: `${(successRate * 100).toFixed(0)}%` },
      { trait_type: "DeFi Interactions", value: profile.stats.categoryCounts.defi },
      { trait_type: "Staking Actions", value: profile.stats.categoryCounts.staking },
      { trait_type: "NFT Interactions", value: profile.stats.categoryCounts.nft },
      { trait_type: "Unique Programs", value: profile.stats.uniqueProgramCount },
      { trait_type: "Soulbound", value: "true" },
      { trait_type: "Standard", value: "Bubblegum V2" },
      ...earnedBadges.map((b) => ({ trait_type: "Badge", value: b })),
    ],
    properties: {
      category: "image",
      creators: [{ address: profile.address, share: 100 }],
      files: [{ uri: imageUrl, type: "image/png" }],
    },
    repsolana: {
      version: "2.0",
      standard: "metaplex-bubblegum-v2-soulbound",
      address: profile.address,
      score: profile.score.total,
      tier,
      badges: earnedBadges,
      breakdown: profile.score.components.map((c) => ({
        label: c.label,
        value: c.value,
        max: c.max,
        detail: c.detail,
      })),
      activitySummary: {
        walletAgeDays: Math.round(profile.stats.walletAgeDays),
        totalTxs: profile.stats.totalTxs,
        successRate,
        defi: profile.stats.categoryCounts.defi,
        staking: profile.stats.categoryCounts.staking,
        nft: profile.stats.categoryCounts.nft,
        uniqueProgramCount: profile.stats.uniqueProgramCount,
        solBalance: profile.stats.solBalance,
      },
      issuedAt: Date.now(),
      soulbound: true,
      collectionMint: ctx.collectionMint,
      merkleTree: ctx.merkleTree,
    },
  };
}

export async function uploadMetadataJSON(
  metadata: OnChainPassportMetadata,
): Promise<string> {
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://rep-solana.vercel.app";
  const params = new URLSearchParams({
    a: metadata.repsolana.address,
    s: String(metadata.repsolana.score),
    t: metadata.repsolana.tier,
  });
  return `${origin}/api/meta?${params.toString()}`.slice(0, 200);
}
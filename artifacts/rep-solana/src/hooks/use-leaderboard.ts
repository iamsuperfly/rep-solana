/**
 * useOnChainLeaderboard — fetches the live leaderboard from the official
 * RepSolana collection via Helius DAS getAssetsByGroup.
 *
 * Falls back to an empty list with `isOnChain: false` when no DAS-capable
 * RPC is configured (i.e. vanilla devnet endpoint).
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { getOnChainLeaderboard, hasDasRpc, type OnChainLeaderboardEntry } from "@/lib/das";
import { computeLiveEndorsementStats } from "@/lib/onchain-endorsements";

export type { OnChainLeaderboardEntry };

export interface UseLeaderboardResult {
  entries: OnChainLeaderboardEntry[];
  loading: boolean;
  /** True when entries come from DAS (live on-chain), false when DAS is unavailable. */
  isOnChain: boolean;
  error: string | null;
  reload: () => void;
}

export function useOnChainLeaderboard(): UseLeaderboardResult {
  const [entries, setEntries] = useState<OnChainLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(hasDasRpc());
  const [isOnChain, setIsOnChain] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Guard against React Strict Mode's double-invocation of effects in
  // development. Without this, two concurrent computeLiveEndorsementStats
  // loops run simultaneously, doubling the RPC call volume and triggering
  // public devnet rate limits on every page load.
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;

    setError(null);
    if (!hasDasRpc()) {
      setLoading(false);
      setIsOnChain(false);
      loadingRef.current = false;
      return;
    }
    setLoading(true);
    try {
      const data = await getOnChainLeaderboard();
      const scoreByAddress = new Map(data.map((e) => [e.address, e.score]));
      const liveStats = await computeLiveEndorsementStats(
        data.map((e) => e.address),
        scoreByAddress,
      );
      const merged = data
        .map((entry) => {
          const live = liveStats.get(entry.address);
          if (!live) return entry;
          return {
            ...entry,
            endorsementWeight: live.endorsementWeight,
            endorsementCount: live.endorsementCount,
          };
        })
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (b.endorsementWeight !== a.endorsementWeight) return b.endorsementWeight - a.endorsementWeight;
          return b.endorsementCount - a.endorsementCount;
        });
      setEntries(merged);
      setIsOnChain(true);
    } catch (err) {
      setError((err as Error).message);
      setIsOnChain(false);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // For manual reload: reset the guard first so the call goes through
  const reload = useCallback(() => {
    loadingRef.current = false;
    void load();
  }, [load]);

  return { entries, loading, isOnChain, error, reload };
}

/**
 * useOnChainEndorsements
 *
 * Scans the Solana chain (devnet) for RepSolana endorsement transactions.
 * An endorsement is a 0.001 SOL system transfer whose transaction also
 * includes a memo instruction whose text starts with "RepSolana endorse".
 *
 * This replaces the localStorage-based getEndorsementView() so endorsements
 * are visible cross-device and cross-browser.
 */
import { useEffect, useState, useCallback } from "react";
import { scanEndorsements, invalidateScanCache, type OnChainEndorsement } from "@/lib/onchain-endorsements";

export function useOnChainEndorsements(address: string | null) {
  const [received, setReceived] = useState<OnChainEndorsement[]>([]);
  const [sent, setSent] = useState<OnChainEndorsement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!address) return;
    // Always bust the cache on an explicit reload so stale entries
    // (e.g. cached before an endorsement was sent) don't block fresh data.
    invalidateScanCache(address);
    setLoading(true);
    setError(null);
    try {
      const all = await scanEndorsements(address);
      setReceived(all.filter((e) => e.to === address));
      setSent(all.filter((e) => e.from === address));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { received, sent, loading, error, reload };
}

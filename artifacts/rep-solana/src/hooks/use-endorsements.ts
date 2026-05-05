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
import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";
import { getDevnetRpcUrl } from "@/lib/bubblegum";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const ENDORSE_LAMPORTS = 100_000; // 0.001 SOL
const ENDORSE_TAG = "RepSolana endorse";
const SCAN_LIMIT = 200;
const BATCH_SIZE = 25;

export interface OnChainEndorsement {
  from: string;
  to: string;
  amountSol: number;
  txSignature: string;
  message?: string;
  ts: number;
}

type AnyIx = {
  program?: string;
  programId?: { toString(): string };
  parsed?: unknown;
  data?: string;
};

function extractMemo(ix: AnyIx): string | null {
  const pid =
    typeof ix.programId?.toString === "function" ? ix.programId.toString() : "";
  if (pid !== MEMO_PROGRAM_ID && ix.program !== "spl-memo") return null;
  if (typeof ix.parsed === "string") return ix.parsed;
  return null;
}

function extractTransfer(
  ix: AnyIx,
): { source: string; destination: string; lamports: number } | null {
  if (ix.program !== "system") return null;
  const p = ix.parsed as
    | {
        type?: string;
        info?: { source?: string; destination?: string; lamports?: number };
      }
    | undefined;
  if (p?.type !== "transfer") return null;
  const { source, destination, lamports } = p?.info ?? {};
  if (!source || !destination || lamports !== ENDORSE_LAMPORTS) return null;
  return { source, destination, lamports };
}

async function scanEndorsements(address: string): Promise<OnChainEndorsement[]> {
  const rpcUrl = getDevnetRpcUrl();
  const conn = new Connection(rpcUrl, "confirmed");

  let sigs: { signature: string; blockTime?: number | null }[];
  try {
    sigs = await conn.getSignaturesForAddress(new PublicKey(address), {
      limit: SCAN_LIMIT,
    });
  } catch {
    return [];
  }
  if (!sigs.length) return [];

  const found: OnChainEndorsement[] = [];

  for (let i = 0; i < sigs.length; i += BATCH_SIZE) {
    const batch = sigs.slice(i, i + BATCH_SIZE);
    let txs: (ParsedTransactionWithMeta | null)[];
    try {
      txs = await conn.getParsedTransactions(
        batch.map((s) => s.signature),
        { maxSupportedTransactionVersion: 0, commitment: "confirmed" },
      );
    } catch {
      continue;
    }

    for (let j = 0; j < txs.length; j++) {
      const tx = txs[j];
      const sigMeta = batch[j];
      if (!tx || tx.meta?.err) continue;

      const ixs: AnyIx[] = [
        ...(tx.transaction.message.instructions as AnyIx[]),
        ...(tx.meta.innerInstructions?.flatMap((ii) =>
          ii.instructions as AnyIx[],
        ) ?? []),
      ];

      let transfer: { source: string; destination: string; lamports: number } | null =
        null;
      let memo: string | null = null;

      for (const ix of ixs) {
        const t = extractTransfer(ix);
        if (t) transfer = t;
        const m = extractMemo(ix);
        if (m) memo = m;
      }

      if (!transfer) continue;
      if (!memo?.startsWith(ENDORSE_TAG)) continue;

      const { source, destination } = transfer;
      const isInvolved = source === address || destination === address;
      if (!isInvolved) continue;

      const msgRaw = memo.slice(ENDORSE_TAG.length).replace(/^:\s*/, "").trim();
      found.push({
        from: source,
        to: destination,
        amountSol: 0.001,
        txSignature: sigMeta.signature,
        message: msgRaw || undefined,
        ts: (sigMeta.blockTime ?? 0) * 1000,
      });
    }
  }

  return found.sort((a, b) => b.ts - a.ts);
}

export function useOnChainEndorsements(address: string | null) {
  const [received, setReceived] = useState<OnChainEndorsement[]>([]);
  const [sent, setSent] = useState<OnChainEndorsement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!address) return;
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
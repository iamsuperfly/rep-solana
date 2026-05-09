import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const ENDORSE_LAMPORTS = 1_000_000; // 0.001 SOL
const ENDORSE_TAG = "RepSolana endorse";
const SCAN_LIMIT = 200;
const BATCH_SIZE = 5; // reduced from 25 – each getParsedTransactions call counts as N requests on QuickNode
const BATCH_DELAY_MS = 350; // pause between batches to stay under 15 req/s

const DEVNET_RPC =
  (import.meta.env.VITE_QUICKNODE_DEVNET_RPC as string | undefined) ??
  "https://api.devnet.solana.com";

const CACHE_TTL_MS = 5 * 60 * 1000;
const scanCache = new Map<string, { data: OnChainEndorsement[]; at: number }>();

export interface OnChainEndorsement {
  from: string;
  to: string;
  amountSol: number;
  txSignature: string;
  message?: string;
  ts: number;
}

/**
 * Drop a single address from the scan cache so the next call to
 * scanEndorsements() fetches fresh data from the chain.
 * Call this after a new endorsement is sent (for both sender and recipient).
 */
export function invalidateScanCache(address: string): void {
  scanCache.delete(address);
}

type AnyIx = {
  program?: string;
  programId?: { toString(): string };
  parsed?: unknown;
  data?: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractMemo(ix: AnyIx): string | null {
  const pid = typeof ix.programId?.toString === "function" ? ix.programId.toString() : "";
  if (pid !== MEMO_PROGRAM_ID && ix.program !== "spl-memo") return null;
  if (typeof ix.parsed === "string") return ix.parsed;
  if (typeof ix.data === "string") {
    try {
      return Buffer.from(ix.data, "base64").toString("utf8");
    } catch {
      return null;
    }
  }
  return null;
}

function extractTransfer(ix: AnyIx): { source: string; destination: string; lamports: number } | null {
  if (ix.program !== "system") return null;
  const p = ix.parsed as
    | { type?: string; info?: { source?: string; destination?: string; lamports?: number } }
    | undefined;
  if (p?.type !== "transfer") return null;
  const { source, destination, lamports } = p?.info ?? {};
  if (!source || !destination || lamports !== ENDORSE_LAMPORTS) return null;
  return { source, destination, lamports };
}

export async function scanEndorsements(address: string): Promise<OnChainEndorsement[]> {
  const cached = scanCache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }

  const conn = new Connection(DEVNET_RPC, "confirmed");

  let sigs: { signature: string; blockTime?: number | null }[];
  try {
    sigs = await conn.getSignaturesForAddress(new PublicKey(address), { limit: SCAN_LIMIT });
  } catch (err) {
    throw new Error(`scanEndorsements: getSignaturesForAddress failed for ${address}: ${(err as Error).message}`);
  }

  if (!sigs.length) {
    scanCache.set(address, { data: [], at: Date.now() });
    return [];
  }

  const found: OnChainEndorsement[] = [];
  for (let i = 0; i < sigs.length; i += BATCH_SIZE) {
    if (i > 0) await sleep(BATCH_DELAY_MS);
    const batch = sigs.slice(i, i + BATCH_SIZE);
    let txs: (ParsedTransactionWithMeta | null)[];
    try {
      txs = await conn.getParsedTransactions(batch.map((s) => s.signature), {
        maxSupportedTransactionVersion: 0,
        commitment: "confirmed",
      });
    } catch (err) {
      console.warn(`scanEndorsements: batch ${i}–${i + BATCH_SIZE} failed, skipping:`, (err as Error).message);
      continue;
    }

    for (let j = 0; j < txs.length; j++) {
      const tx = txs[j];
      const sigMeta = batch[j];
      if (!tx || tx.meta?.err) continue;

      const ixs: AnyIx[] = [
        ...(tx.transaction.message.instructions as AnyIx[]),
        ...(tx.meta.innerInstructions?.flatMap((ii) => ii.instructions as AnyIx[]) ?? []),
      ];

      let transfer: { source: string; destination: string; lamports: number } | null = null;
      let memo: string | null = null;
      for (const ix of ixs) {
        const t = extractTransfer(ix);
        if (t) transfer = t;
        const m = extractMemo(ix);
        if (m) memo = m;
      }

      if (!transfer || !memo?.startsWith(ENDORSE_TAG)) continue;

      const { source, destination } = transfer;
      if (source !== address && destination !== address) continue;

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

  const sorted = found.sort((a, b) => b.ts - a.ts);
  scanCache.set(address, { data: sorted, at: Date.now() });
  return sorted;
}

export async function computeLiveEndorsementStats(
  addresses: string[],
  scoreByAddress: Map<string, number>,
): Promise<Map<string, { endorsementWeight: number; endorsementCount: number }>> {
  const stats = new Map<string, { endorsementWeight: number; endorsementCount: number }>();

  for (const address of addresses) {
    let endorsements: OnChainEndorsement[];
    try {
      endorsements = await scanEndorsements(address);
    } catch {
      stats.set(address, { endorsementWeight: 0, endorsementCount: 0 });
      continue;
    }

    const received = endorsements.filter((e) => e.to === address);
    const latestByEndorser = new Map<string, OnChainEndorsement>();
    for (const e of received) {
      const existing = latestByEndorser.get(e.from);
      if (!existing || e.ts > existing.ts) latestByEndorser.set(e.from, e);
    }

    let weight = 0;
    for (const from of latestByEndorser.keys()) {
      const s = scoreByAddress.get(from) ?? 0;
      if (s > 0) weight += s / 100;
    }
    stats.set(address, {
      endorsementWeight: Number(weight.toFixed(2)),
      endorsementCount: latestByEndorser.size,
    });
  }

  return stats;
}


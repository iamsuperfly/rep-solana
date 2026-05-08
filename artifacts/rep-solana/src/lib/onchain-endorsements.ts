import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const ENDORSE_LAMPORTS = 1_000_000; // 0.001 SOL
const ENDORSE_TAG = "RepSolana endorse";
const SCAN_LIMIT = 200;
const BATCH_SIZE = 25;

// Public devnet RPC for endorsement scanning.
// Helius is reserved for DAS (leaderboard getAssetsByGroup) only — its free
// plan blocks batch getParsedTransactions calls.
const PUBLIC_DEVNET_RPC = "https://api.devnet.solana.com";

// ─── Scan result cache (5 min TTL) ───────────────────────────────────────────
// Profile hook and leaderboard hook both scan addresses. Caching prevents
// double RPC work when the same address appears in both.
const CACHE_TTL_MS = 5 * 60 * 1000;
const scanCache = new Map<string, { data: OnChainEndorsement[]; at: number }>();

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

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
    console.log("[scanEndorsements] cache hit:", address, "| found:", cached.data.length);
    return cached.data;
  }

  console.log("[scanEndorsements] address:", address);
  const conn = new Connection(PUBLIC_DEVNET_RPC, "confirmed");

  let sigs: { signature: string; blockTime?: number | null }[];
  try {
    sigs = await conn.getSignaturesForAddress(new PublicKey(address), { limit: SCAN_LIMIT });
    console.log("[scanEndorsements] signatures fetched:", sigs.length);
  } catch (err) {
    throw new Error(`[scanEndorsements] getSignaturesForAddress failed: ${(err as Error).message}`);
  }

  if (!sigs.length) {
    scanCache.set(address, { data: [], at: Date.now() });
    return [];
  }

  const found: OnChainEndorsement[] = [];
  for (let i = 0; i < sigs.length; i += BATCH_SIZE) {
    if (i > 0) await sleep(200); // small gap between batches within one address

    const batch = sigs.slice(i, i + BATCH_SIZE);
    let txs: (ParsedTransactionWithMeta | null)[];

    const fetchBatch = () =>
      conn.getParsedTransactions(batch.map((s) => s.signature), {
        maxSupportedTransactionVersion: 0,
        commitment: "confirmed",
      });

    try {
      txs = await fetchBatch();
    } catch {
      console.warn(`[scanEndorsements] batch ${i}-${i + BATCH_SIZE} rate-limited, retrying in 1 s…`);
      await sleep(1000);
      try {
        txs = await fetchBatch();
      } catch (err2) {
        console.warn(`[scanEndorsements] batch ${i}-${i + BATCH_SIZE} failed after retry, skipping:`, (err2 as Error).message);
        continue;
      }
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

      console.log("[scanEndorsements] found endorsement:", { from: source, to: destination, sig: sigMeta.signature });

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
  console.log("[scanEndorsements] total endorsements found:", sorted.length);
  return sorted;
}

export async function computeLiveEndorsementStats(
  addresses: string[],
  scoreByAddress: Map<string, number>,
): Promise<Map<string, { endorsementWeight: number; endorsementCount: number }>> {
  const stats = new Map<string, { endorsementWeight: number; endorsementCount: number }>();

  for (let i = 0; i < addresses.length; i++) {
    if (i > 0) await sleep(1000); // 1 s between addresses — well within public RPC limits

    const address = addresses[i];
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

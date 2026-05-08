import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const ENDORSE_LAMPORTS = 1_000_000; // 0.001 SOL
const ENDORSE_TAG = "RepSolana endorse";
const SCAN_LIMIT = 200;

// Use the public devnet RPC for endorsement scanning.
// Helius is reserved for DAS (leaderboard) only — its free plan blocks
// batch getParsedTransactions calls.
const PUBLIC_DEVNET_RPC = "https://api.devnet.solana.com";

// ─── Global serialization queue ──────────────────────────────────────────────
// Both useOnChainEndorsements (profile) and useOnChainLeaderboard (bulk) mount
// at the same time and share the same public RPC budget. A promise-chain queue
// ensures at most one getParsedTransaction call is in-flight at a time across
// ALL callers, with a small gap between calls.
let rpcQueue: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;
const RPC_GAP_MS = 250; // ms between individual transaction fetches

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function throttledGetTx(
  conn: Connection,
  signature: string,
): Promise<ParsedTransactionWithMeta | null> {
  // Chain onto the shared queue — serializes across all concurrent callers.
  const call = rpcQueue.then(async () => {
    const gap = lastCallAt === 0 ? 0 : Math.max(0, RPC_GAP_MS - (Date.now() - lastCallAt));
    if (gap > 0) await sleep(gap);
    lastCallAt = Date.now();
    return conn.getParsedTransaction(signature, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    });
  }) as Promise<ParsedTransactionWithMeta | null>;
  // Failures must not break the queue for subsequent callers
  rpcQueue = call.catch(() => {});
  return call;
}

// ─── Scan result cache ────────────────────────────────────────────────────────
// When the profile hook scans an address the result is cached. The leaderboard
// hook scans the same address moments later and gets the cached result for free.
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const scanCache = new Map<string, { data: OnChainEndorsement[]; at: number }>();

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
  // Return cached result if still fresh
  const cached = scanCache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    console.log("[scanEndorsements] cache hit:", address, "| found:", cached.data.length);
    return cached.data;
  }

  console.log("[scanEndorsements] address:", address);
  const conn = new Connection(PUBLIC_DEVNET_RPC, "confirmed");

  // ── Step 1: getSignaturesForAddress ──────────────────────────────────────
  // This call returns the memo text inline for each signature — no
  // getParsedTransactions needed for the initial filter pass.
  let sigs: { signature: string; blockTime?: number | null; memo?: string | null }[];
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

  // ── Step 2: Pre-filter by memo field ─────────────────────────────────────
  // The memo field is included in getSignaturesForAddress response for free.
  // For a typical wallet with 200 transactions, maybe 0–5 will match.
  // This eliminates batch getParsedTransactions calls entirely for most addresses.
  const candidates = sigs.filter((s) => s.memo?.includes(ENDORSE_TAG));
  console.log("[scanEndorsements] memo-filtered candidates:", candidates.length, "of", sigs.length);

  if (!candidates.length) {
    scanCache.set(address, { data: [], at: Date.now() });
    return [];
  }

  // ── Step 3: Fetch only the candidate transactions ─────────────────────────
  // Typically 0–3 calls per address vs 1–8 full batches of 25 before.
  // Goes through the shared queue to coordinate with concurrent hook calls.
  const found: OnChainEndorsement[] = [];
  for (const sigMeta of candidates) {
    let tx: ParsedTransactionWithMeta | null;
    try {
      tx = await throttledGetTx(conn, sigMeta.signature);
    } catch (err) {
      console.warn("[scanEndorsements] getParsedTransaction failed, skipping:", (err as Error).message);
      continue;
    }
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

    console.log("[scanEndorsements] confirmed endorsement:", { from: source, to: destination, sig: sigMeta.signature });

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

  // Sequential loop — scanEndorsements' promise queue handles RPC serialization.
  // Most addresses will hit the memo-filter early and make zero getParsedTransaction
  // calls, making this very fast in practice.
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

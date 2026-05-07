import { Connection, PublicKey, ParsedTransactionWithMeta } from "@solana/web3.js";
import { getDevnetRpcUrl } from "@/lib/bubblegum";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const ENDORSE_LAMPORTS = 1_000_000; // 0.001 SOL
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

export async function scanEndorsements(address: string): Promise<OnChainEndorsement[]> {
  const rpcUrl = getDevnetRpcUrl();
  // DEBUG: log which RPC endpoint is being used
  console.log("[scanEndorsements] address:", address, "| rpc:", rpcUrl);

  const conn = new Connection(rpcUrl, "confirmed");
  let sigs: { signature: string; blockTime?: number | null }[];
  try {
    sigs = await conn.getSignaturesForAddress(new PublicKey(address), { limit: SCAN_LIMIT });
    console.log("[scanEndorsements] signatures fetched:", sigs.length);
  } catch (err) {
    throw new Error(`[scanEndorsements] getSignaturesForAddress failed for ${address}: ${(err as Error).message}`);
  }
  if (!sigs.length) {
    console.log("[scanEndorsements] no signatures found for address");
    return [];
  }

  const found: OnChainEndorsement[] = [];
  for (let i = 0; i < sigs.length; i += BATCH_SIZE) {
    const batch = sigs.slice(i, i + BATCH_SIZE);
    let txs: (ParsedTransactionWithMeta | null)[];
    try {
      txs = await conn.getParsedTransactions(batch.map((s) => s.signature), {
        maxSupportedTransactionVersion: 0,
        commitment: "confirmed",
      });
      // DEBUG: log how many txs came back vs nulls
      const nullCount = txs.filter((t) => t === null).length;
      if (nullCount > 0) {
        console.warn(`[scanEndorsements] batch ${i}-${i + BATCH_SIZE}: ${nullCount}/${txs.length} txs returned null`);
      }
    } catch (err) {
      throw new Error(`[scanEndorsements] getParsedTransactions failed (batch ${i}-${i + BATCH_SIZE}): ${(err as Error).message}`);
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

      // DEBUG: log each endorsement found
      console.log("[scanEndorsements] found endorsement:", { from: source, to: destination, memo, sig: sigMeta.signature });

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

  console.log("[scanEndorsements] total endorsements found:", found.length);
  return found.sort((a, b) => b.ts - a.ts);
}

export async function computeLiveEndorsementStats(
  addresses: string[],
  scoreByAddress: Map<string, number>,
): Promise<Map<string, { endorsementWeight: number; endorsementCount: number }>> {
  const stats = new Map<string, { endorsementWeight: number; endorsementCount: number }>();

  await Promise.all(
    addresses.map(async (address) => {
      const endorsements = await scanEndorsements(address);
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
    }),
  );

  return stats;
}

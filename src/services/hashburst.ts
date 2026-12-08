/**
 * src/services/hashburst.ts  — versione aggiornata
 *
 * Usa config.ts come unica sorgente degli URL.
 * Failover automatico tra tutti i nodi in NODE_LIST.
 * Cache locale IndexedDB per funzionamento degradato offline.
 */

import { networkCache } from '../lib/localStore';
import {
  NODE_LIST,
  IPFS_GATEWAY,
  IPFS_API,
  HVM_ENDPOINT,
  CHAIN_ID,
  NODE_TIMEOUT_MS,
} from '../lib/config';

// ── Tipi risposta nodo ────────────────────────────────────────────────────────

export interface NodeStatus {
  status:      'online' | 'offline';
  blockHeight: number;
  peers:       number;
  version:     string;
  chainId:     number;
  tps:         number;
  nodeId:      string;
}

export interface Block {
  number:       number;
  hash:         string;
  parentHash:   string;
  timestamp:    number;
  transactions: number;
  miner:        string;
  size:         number;
}

export interface Transaction {
  hash:        string;
  from:        string;
  to:          string;
  value:       string;
  blockNumber: number;
  timestamp:   number;
  status:      'success' | 'failed' | 'pending';
  gasUsed:     number;
}

export interface WalletBalance {
  address: string;
  balance: number;
  symbol:  string;
  txCount: number;
}

// ── Client con failover su NODE_LIST ─────────────────────────────────────────

class HashBurstClient {

  private async fetchWithFailover<T>(
    path: string,
    options?: RequestInit,
    cacheKey?: string,
    cacheTtl = 10
  ): Promise<T> {

    // Cache locale prima di fare rete
    if (cacheKey && !options?.method) {
      const cached = await networkCache.get<T>(cacheKey);
      if (cached !== null) return cached;
    }

    let lastError: Error | null = null;

    for (const baseUrl of NODE_LIST) {
      try {
        const res = await fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...(options?.headers ?? {}),
          },
          signal: AbortSignal.timeout(NODE_TIMEOUT_MS),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json() as T;

        if (cacheKey) {
          await networkCache.set(cacheKey, data, cacheTtl);
          // Salva anche versione stale (usata se tutti i nodi sono giù)
          await networkCache.set(cacheKey + '_stale', data, cacheTtl * 100);
        }

        return data;

      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        continue;
      }
    }

    // Tutti i nodi offline — usa cache stale
    if (cacheKey) {
      const stale = await networkCache.get<T>(cacheKey + '_stale');
      if (stale !== null) {
        console.warn('[HashBurst] Tutti i nodi offline: uso cache stale:', cacheKey);
        return stale;
      }
    }

    throw lastError ?? new Error('Tutti i nodi HashBurst non raggiungibili');
  }

  // ── Canonical public Mainnet RPC ─────────────────────────────────────────────

  private async rpc<T>(method: string, params: unknown[] = []): Promise<T> {
    const res = await fetch(HVM_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: 1,
      }),
      signal: AbortSignal.timeout(NODE_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error(`RPC HTTP ${res.status}`);
    }

    const payload = await res.json() as {
      result?: T;
      error?: { code?: number; message?: string };
    };

    if (payload.error) {
      throw new Error(
        payload.error.message ??
        `RPC error ${payload.error.code ?? 'unknown'}`
      );
    }

    if (payload.result === undefined) {
      throw new Error(`RPC ${method} returned no result`);
    }

    return payload.result;
  }

  private hexNumber(value: string | null | undefined): number {
    if (!value) return 0;
    const parsed = Number.parseInt(value, 16);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  async getStatus(): Promise<NodeStatus> {
    const [chainHex, blockHex, version] = await Promise.all([
      this.rpc<string>('eth_chainId'),
      this.rpc<string>('eth_blockNumber'),
      this.rpc<string>('web3_clientVersion'),
    ]);

    const evmChainId = this.hexNumber(chainHex);

    if (evmChainId !== 0x484201) {
      throw new Error(
        `Unexpected HashBurst Mainnet EVM chain ID: ${chainHex}`
      );
    }

    return {
      status: 'online',
      blockHeight: this.hexNumber(blockHex),
      peers: 0,
      version,
      chainId: CHAIN_ID,
      tps: 0,
      nodeId: 'public-mainnet-rpc',
    };
  }

  async getBlocks(limit = 10): Promise<Block[]> {
    const latestHex = await this.rpc<string>('eth_blockNumber');
    const latest = this.hexNumber(latestHex);

    const count = Math.max(0, Math.min(limit, latest + 1));

    const numbers = Array.from(
      { length: count },
      (_, i) => latest - i
    );

    type RpcBlock = {
      number?: string;
      hash?: string;
      parentHash?: string;
      timestamp?: string;
      transactions?: unknown[];
      miner?: string;
      size?: string;
    };

    const rows = await Promise.all(
      numbers.map((n) =>
        this.rpc<RpcBlock | null>(
          'eth_getBlockByNumber',
          [`0x${n.toString(16)}`, false]
        )
      )
    );

    return rows
      .filter((b): b is RpcBlock => b !== null)
      .map((b) => ({
        number: this.hexNumber(b.number),
        hash: b.hash ?? '',
        parentHash: b.parentHash ?? '',
        timestamp: this.hexNumber(b.timestamp),
        transactions: Array.isArray(b.transactions)
          ? b.transactions.length
          : 0,
        miner: b.miner ?? '',
        size: this.hexNumber(b.size),
      }));
  }

  async getBlockByNumber(n: number): Promise<Block> {
    type RpcBlock = {
      number?: string;
      hash?: string;
      parentHash?: string;
      timestamp?: string;
      transactions?: unknown[];
      miner?: string;
      size?: string;
    };

    const b = await this.rpc<RpcBlock | null>(
      'eth_getBlockByNumber',
      [`0x${n.toString(16)}`, false]
    );

    if (!b) {
      throw new Error(`Block ${n} not found`);
    }

    return {
      number: this.hexNumber(b.number),
      hash: b.hash ?? '',
      parentHash: b.parentHash ?? '',
      timestamp: this.hexNumber(b.timestamp),
      transactions: Array.isArray(b.transactions)
        ? b.transactions.length
        : 0,
      miner: b.miner ?? '',
      size: this.hexNumber(b.size),
    };
  }

  async getTransactions(_limit = 20): Promise<Transaction[]> {
    // The canonical public Mainnet RPC currently exposes block data but
    // no indexed recent-transactions endpoint. Absence of that optional
    // view must not mark the entire network offline.
    return [];
  }

  async getTransaction(hash: string): Promise<Transaction> {
    type RpcTx = {
      hash?: string;
      from?: string;
      to?: string | null;
      value?: string;
      blockNumber?: string | null;
    };

    const tx = await this.rpc<RpcTx | null>(
      'eth_getTransactionByHash',
      [hash]
    );

    if (!tx) {
      throw new Error(`Transaction ${hash} not found`);
    }

    return {
      hash: tx.hash ?? hash,
      from: tx.from ?? '',
      to: tx.to ?? '',
      value: String(
        tx.value ? BigInt(tx.value) : 0n
      ),
      blockNumber: this.hexNumber(tx.blockNumber ?? undefined),
      timestamp: 0,
      status: 'pending',
      gasUsed: 0,
    };
  }

  async getWalletTransactions(
    _address: string,
    _limit = 50
  ): Promise<Transaction[]> {
    // No public indexed account-history method is currently part of the
    // canonical Mainnet RPC surface.
    return [];
  }

  // ── Balance ──────────────────────────────────────────────────────────────────

  async getBalance(address: string): Promise<WalletBalance> {
    return this.fetchWithFailover<WalletBalance>(
      `/wallets/${address}/balance`, undefined, `balance_${address}`, 15
    );
  }

  // ── Broadcast transazione ────────────────────────────────────────────────────

  async sendTransaction(signedTx: Record<string, unknown>): Promise<{ txHash: string }> {
    return this.fetchWithFailover<{ txHash: string }>('/transactions', {
      method: 'POST',
      body:   JSON.stringify(signedTx),
    });
  }

  // ── IPFS ─────────────────────────────────────────────────────────────────────

  async uploadToIPFS(file: File): Promise<{ cid: string; url: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${IPFS_API}/api/v0/add`, {
      method: 'POST',
      body:   formData,
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) throw new Error('Upload IPFS fallito');
    const data = await res.json();
    return {
      cid: data.Hash,
      url: `${IPFS_GATEWAY}/${data.Hash}`,
    };
  }

  // ── Health check di tutti i nodi ─────────────────────────────────────────────

  async checkAllNodes(): Promise<Array<{ url: string; online: boolean; latencyMs?: number }>> {
    return Promise.all(
      NODE_LIST.map(async (url) => {
        const t0 = Date.now();
        try {
          const res = await fetch(`${url}/status`, {
            signal: AbortSignal.timeout(3000),
          });
          return { url, online: res.ok, latencyMs: Date.now() - t0 };
        } catch {
          return { url, online: false };
        }
      })
    );
  }
}

export const hashburstClient = new HashBurstClient();

/**
 * src/hooks/useNetwork.ts
 *
 * Hook React per lo stato della rete HashBurst.
 * Polling automatico con cache locale — funziona anche offline
 * ritornando gli ultimi dati validi dalla cache IndexedDB.
 */

import { useState, useEffect, useCallback } from 'react';
import { hashburstClient, type NodeStatus, type Block, type Transaction } from '../services/hashburst';

interface UseNetworkReturn {
  status:        NodeStatus | null;
  blocks:        Block[];
  transactions:  Transaction[];
  loading:       boolean;
  error:         string | null;
  isOnline:      boolean;
  lastUpdated:   Date | null;
  refresh:       () => Promise<void>;
}

export function useNetwork(pollIntervalMs = 15_000): UseNetworkReturn {
  const [status,       setStatus]       = useState<NodeStatus | null>(null);
  const [blocks,       setBlocks]       = useState<Block[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState<string | null>(null);
  const [isOnline,     setIsOnline]     = useState(false);
  const [lastUpdated,  setLastUpdated]  = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    try {
      // Network liveness is determined exclusively by the canonical
      // Mainnet status/RPC check. Optional data views must not turn a
      // healthy network into a false Offline state.
      const st = await hashburstClient.getStatus();

      setStatus(st);
      setIsOnline(true);
      setLastUpdated(new Date());

      const [blocksResult, transactionsResult] = await Promise.allSettled([
        hashburstClient.getBlocks(10),
        hashburstClient.getTransactions(20),
      ]);

      if (blocksResult.status === 'fulfilled') {
        setBlocks(blocksResult.value);
      }

      if (transactionsResult.status === 'fulfilled') {
        setTransactions(transactionsResult.value);
      }

      const partialFailures: string[] = [];

      if (blocksResult.status === 'rejected') {
        partialFailures.push(
          blocksResult.reason instanceof Error
            ? `Blocks: ${blocksResult.reason.message}`
            : 'Blocks unavailable'
        );
      }

      if (transactionsResult.status === 'rejected') {
        partialFailures.push(
          transactionsResult.reason instanceof Error
            ? `Transactions: ${transactionsResult.reason.message}`
            : 'Transactions unavailable'
        );
      }

      setError(
        partialFailures.length > 0
          ? partialFailures.join(' | ')
          : null
      );
    } catch (e) {
      // Only failure of the canonical Mainnet liveness check is allowed
      // to mark the network Offline.
      setIsOnline(false);
      const msg = e instanceof Error ? e.message : 'Rete non raggiungibile';
      setError(msg);
      // Preserve previously rendered data during a genuine outage.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, pollIntervalMs);
    return () => clearInterval(interval);
  }, [refresh, pollIntervalMs]);

  return {
    status, blocks, transactions,
    loading, error, isOnline, lastUpdated,
    refresh,
  };
}

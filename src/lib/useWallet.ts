'use client';

import { useCallback, useState } from 'react';
import { getPublicKey, isConnected } from '@stellar/freighter-api';

/** Freighter connection state with a user-facing reason when it fails. */
export function useWallet() {
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setConnectError(null);
    setIsConnecting(true);
    try {
      if (!(await isConnected())) {
        setConnectError(
          'Freighter isn’t installed in this browser. Install it from freighter.app, then reload this page.',
        );
        return;
      }
      const key = await getPublicKey();
      if (!key) {
        setConnectError('Freighter didn’t share an account. Unlock Freighter and try again.');
        return;
      }
      setWalletAddress(key);
    } catch (error) {
      console.error('Failed to connect to Freighter:', error);
      setConnectError('Couldn’t connect to Freighter. Unlock it, allow this site, and try again.');
    } finally {
      setIsConnecting(false);
    }
  }, []);

  return { walletAddress, isConnecting, connectError, clearConnectError: () => setConnectError(null), connect };
}

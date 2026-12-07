import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

/** How long to wait for the backend to acknowledge an emitted RFQ event. */
export const RFQ_ACK_TIMEOUT_MS = 10_000;

let rfqSocket: Socket | null = null;

/**
 * Returns the app-wide RFQ socket, creating it on first use. Components must
 * only `off()` their own handlers on unmount — never `disconnect()` — so the
 * shared connection survives navigation between pages.
 */
export function getRfqSocket(): Socket {
  if (!rfqSocket) {
    rfqSocket = io(`${BACKEND_URL}/rfq`, {
      transports: ['websocket', 'polling'],
    });

    rfqSocket.on('connect_error', (err) => {
      console.error('RFQ socket connection error:', err?.message || err);
    });
  }
  return rfqSocket;
}

export type RfqRole = 'IMPORTER' | 'MARKET_MAKER';

/**
 * Tells the backend which wallet/role this socket belongs to so it joins the
 * right rooms (the gateway only delivers quotes/matches to the counterparties
 * and RFQ broadcasts to desks). The identity is also stored in the handshake
 * `auth`, so it's re-sent automatically after a reconnect.
 *
 * NOTE: this is a client-asserted identity until signed wallet auth lands
 * (equator-backend issue #1).
 */
export async function identifyRfqSocket(walletAddress: string, role: RfqRole): Promise<void> {
  const socket = getRfqSocket();
  socket.auth = { walletAddress, role };
  // Wait for the ack: the gateway validates `authenticate` asynchronously, so a
  // request sent right after it (e.g. get_open_rfqs) can otherwise be answered
  // before the wallet is known and come back with every quote filtered out.
  // If the socket isn't connected yet the emit is buffered and sent on connect.
  await emitRfqEvent('authenticate', { walletAddress, role });
}

interface GatewayAck {
  status?: 'SUCCESS' | 'ERROR';
  message?: string;
}

/**
 * Emits an RFQ event and resolves with the gateway's acknowledgement. Rejects if
 * the backend doesn't respond within RFQ_ACK_TIMEOUT_MS or replies with
 * `{ status: 'ERROR' }`.
 */
export async function emitRfqEvent<T extends object = object>(
  event: string,
  payload: unknown,
): Promise<T & GatewayAck> {
  let res: T & GatewayAck;
  try {
    res = await getRfqSocket().timeout(RFQ_ACK_TIMEOUT_MS).emitWithAck(event, payload);
  } catch {
    throw new Error('The RFQ server did not respond. Check your connection and try again.');
  }
  if (res?.status === 'ERROR') {
    throw new Error(res.message || `The RFQ server rejected "${event}".`);
  }
  return res;
}

/** Tracks whether the shared RFQ socket is currently connected. */
export function useRfqSocketConnected(): boolean {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getRfqSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  return connected;
}

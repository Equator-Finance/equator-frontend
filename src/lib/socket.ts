import { io, Socket } from 'socket.io-client';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

let rfqSocket: Socket | null = null;

export function getRfqSocket(): Socket {
  if (!rfqSocket) {
    rfqSocket = io(`${BACKEND_URL}/rfq`, {
      transports: ['websocket', 'polling'],
      // keep connection alive across component mounts/unmounts
      autoConnect: true,
    });

    rfqSocket.on('connect_error', (err) => {
      console.error('RFQ socket connection error:', err?.message || err);
    });
  }
  return rfqSocket;
}


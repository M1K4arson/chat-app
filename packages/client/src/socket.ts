import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@chat/shared';

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Connects to the page's own origin; Vite (dev) or Express (prod) routes /socket.io to the API. */
export function createSocket(): ChatSocket {
  const socket: ChatSocket = io({ autoConnect: false });
  return socket;
}

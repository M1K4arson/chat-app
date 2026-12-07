import type { Server } from 'socket.io';
import {
  joinPayloadSchema,
  LIMITS,
  sendPayloadSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@chat/shared';
import type { Logger } from './logger';
import type { MessageStore } from './store';

export interface SocketData {
  room?: string;
  username?: string;
}

export type ChatIoServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

/** Sliding-window limiter: at most `limit` calls per `windowMs`. */
function createLimiter(limit: number, windowMs: number) {
  let hits: number[] = [];
  return (): boolean => {
    const now = Date.now();
    hits = hits.filter((t) => now - t < windowMs);
    if (hits.length >= limit) return false;
    hits.push(now);
    return true;
  };
}

export function registerSocketHandlers(
  io: ChatIoServer,
  store: MessageStore,
  logger: Logger,
): void {
  const broadcastPresence = async (room: string): Promise<void> => {
    const sockets = await io.in(room).fetchSockets();
    const users = [...new Set(sockets.map((s) => s.data.username).filter(Boolean) as string[])];
    io.to(room).emit('presence:update', { room, users: users.sort() });
  };

  io.on('connection', (socket) => {
    const log = logger.child({ socketId: socket.id });
    const allowSend = createLimiter(10, 5000);
    log.debug('client connected');

    // Socket.IO ignores the promise returned by a handler, so surface failures ourselves.
    const run = (task: () => Promise<void>): void => {
      task().catch((err: unknown) => log.error({ err }, 'socket handler failed'));
    };

    socket.on('room:join', (payload, ack) => {
      run(async () => {
        const parsed = joinPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: 'Invalid room or username' });
          return;
        }
        const { room, username } = parsed.data;

        const previous = socket.data.room;
        if (previous && previous !== room) {
          await socket.leave(previous);
          socket.data.room = undefined;
          await broadcastPresence(previous);
        }

        socket.data.room = room;
        socket.data.username = username;
        await socket.join(room);

        const history = await store.recent(room, LIMITS.history);
        ack({ ok: true, history });
        await broadcastPresence(room);
        log.debug({ room, username }, 'joined room');
      });
    });

    socket.on('message:send', (payload, ack) => {
      run(async () => {
        const { room, username } = socket.data;
        if (!room || !username) {
          ack({ ok: false, error: 'Join a room first' });
          return;
        }
        const parsed = sendPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          ack({ ok: false, error: 'Message must be 1-2000 characters' });
          return;
        }
        if (!allowSend()) {
          ack({ ok: false, error: 'You are sending messages too fast' });
          return;
        }

        const message = await store.add({
          room,
          username,
          body: parsed.data.body,
        });
        io.to(room).emit('message:new', message);
        ack({ ok: true, message });
      });
    });

    socket.on('disconnect', (reason) => {
      log.debug({ reason }, 'client disconnected');
      const { room } = socket.data;
      if (room) run(() => broadcastPresence(room));
    });
  });
}

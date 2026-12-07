import { z } from 'zod';

export const LIMITS = {
  username: 24,
  room: 32,
  message: 2000,
  history: 50,
} as const;

export const usernameSchema = z.string().trim().min(1, 'Pick a name').max(LIMITS.username);

export const roomSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Pick a room')
  .max(LIMITS.room)
  .regex(/^[a-z0-9-]+$/, 'Use letters, numbers and dashes only');

export const messageBodySchema = z.string().trim().min(1).max(LIMITS.message);

export const joinPayloadSchema = z.object({
  room: roomSchema,
  username: usernameSchema,
});
export const sendPayloadSchema = z.object({ body: messageBodySchema });

export type JoinPayload = z.infer<typeof joinPayloadSchema>;
export type SendPayload = z.infer<typeof sendPayloadSchema>;

export interface ChatMessage {
  id: string;
  room: string;
  username: string;
  body: string;
  /** ISO 8601 timestamp */
  createdAt: string;
}

export interface PresenceUpdate {
  room: string;
  users: string[];
}

export type Ack<T> = ({ ok: true } & T) | { ok: false; error: string };

export interface ServerToClientEvents {
  'message:new': (message: ChatMessage) => void;
  'presence:update': (update: PresenceUpdate) => void;
}

export interface ClientToServerEvents {
  'room:join': (payload: JoinPayload, ack: (res: Ack<{ history: ChatMessage[] }>) => void) => void;
  'message:send': (payload: SendPayload, ack: (res: Ack<{ message: ChatMessage }>) => void) => void;
}

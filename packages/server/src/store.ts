import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import type { ChatMessage } from '@chat/shared';

export type NewMessage = Pick<ChatMessage, 'room' | 'username' | 'body'>;

/** Storage boundary: swap the implementation without touching the socket layer. */
export interface MessageStore {
  init(): Promise<void>;
  add(message: NewMessage): Promise<ChatMessage>;
  /** Newest `limit` messages for a room, oldest first. */
  recent(room: string, limit: number): Promise<ChatMessage[]>;
  /** Throws when the backing store is unreachable (used by the health check). */
  ping(): Promise<void>;
  close(): Promise<void>;
}

/** Volatile store for tests and for running without a database. */
export class MemoryStore implements MessageStore {
  private readonly rooms = new Map<string, ChatMessage[]>();
  private nextId = 1;

  init(): Promise<void> {
    return Promise.resolve();
  }

  add(message: NewMessage): Promise<ChatMessage> {
    const stored: ChatMessage = {
      ...message,
      id: String(this.nextId++),
      createdAt: new Date().toISOString(),
    };
    const history = this.rooms.get(message.room) ?? [];
    history.push(stored);
    if (history.length > 1000) history.shift();
    this.rooms.set(message.room, history);
    return Promise.resolve(stored);
  }

  recent(room: string, limit: number): Promise<ChatMessage[]> {
    return Promise.resolve((this.rooms.get(room) ?? []).slice(-limit));
  }

  ping(): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

interface MessageRow {
  id: string;
  room: string;
  username: string;
  body: string;
  created_at: Date;
}

const toMessage = (row: MessageRow): ChatMessage => ({
  id: row.id,
  room: row.room,
  username: row.username,
  body: row.body,
  createdAt: row.created_at.toISOString(),
});

const COLUMNS = 'id::text AS id, room, username, body, created_at';

export class PgStore implements MessageStore {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 10 });
  }

  async init(): Promise<void> {
    // The database container can report "started" before it accepts connections.
    for (let attempt = 1; ; attempt++) {
      try {
        await this.pool.query('SELECT 1');
        break;
      } catch (err) {
        if (attempt >= 10) throw err;
        await sleep(1000);
      }
    }

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id         BIGSERIAL PRIMARY KEY,
        room       TEXT        NOT NULL,
        username   TEXT        NOT NULL,
        body       TEXT        NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS messages_room_id_idx ON messages (room, id DESC);
    `);
  }

  async add(message: NewMessage): Promise<ChatMessage> {
    const { rows } = await this.pool.query<MessageRow>(
      `INSERT INTO messages (room, username, body) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
      [message.room, message.username, message.body],
    );
    const row = rows[0];
    if (!row) throw new Error('INSERT returned no row');
    return toMessage(row);
  }

  async recent(room: string, limit: number): Promise<ChatMessage[]> {
    const { rows } = await this.pool.query<MessageRow>(
      `SELECT ${COLUMNS} FROM messages WHERE room = $1 ORDER BY id DESC LIMIT $2`,
      [room, limit],
    );
    return rows.reverse().map(toMessage);
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

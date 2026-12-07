import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChatMessage, ClientToServerEvents, ServerToClientEvents } from '@chat/shared';
import { createChatServer, type ChatServer } from './app';
import { loadConfig } from './config';
import { createLogger } from './logger';
import { MemoryStore } from './store';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('chat server', () => {
  let server: ChatServer;
  let port: number;
  let clients: Client[];

  beforeEach(async () => {
    clients = [];
    const config = loadConfig({ NODE_ENV: 'test' });
    server = createChatServer({
      config,
      logger: createLogger(config),
      store: new MemoryStore(),
    });
    port = await server.listen(0);
  });

  afterEach(async () => {
    clients.forEach((c) => c.disconnect());
    await server.close();
  });

  async function newClient(): Promise<Client> {
    const client: Client = connect(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
    });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    return client;
  }

  const nextMessage = (client: Client) =>
    new Promise<ChatMessage>((resolve) => client.once('message:new', resolve));

  it('reports health', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok' });
  });

  it('delivers messages to everyone in the room, and only that room', async () => {
    const [ada, grace, linus] = [await newClient(), await newClient(), await newClient()] as [
      Client,
      Client,
      Client,
    ];
    await ada.emitWithAck('room:join', { room: 'general', username: 'ada' });
    await grace.emitWithAck('room:join', {
      room: 'general',
      username: 'grace',
    });
    await linus.emitWithAck('room:join', { room: 'other', username: 'linus' });

    let leaked = false;
    linus.on('message:new', () => (leaked = true));

    const received = nextMessage(grace);
    const ack = await ada.emitWithAck('message:send', { body: 'hello there' });

    expect(ack.ok).toBe(true);
    expect(await received).toMatchObject({
      room: 'general',
      username: 'ada',
      body: 'hello there',
    });
    expect(leaked).toBe(false);
  });

  it('sends history to a client that joins later', async () => {
    const ada = await newClient();
    await ada.emitWithAck('room:join', { room: 'general', username: 'ada' });
    await ada.emitWithAck('message:send', { body: 'first' });
    await ada.emitWithAck('message:send', { body: 'second' });

    const grace = await newClient();
    const res = await grace.emitWithAck('room:join', {
      room: 'general',
      username: 'grace',
    });

    expect(res.ok && res.history.map((m) => m.body)).toEqual(['first', 'second']);
  });

  it('rejects invalid payloads and sending before joining', async () => {
    const client = await newClient();

    const early = await client.emitWithAck('message:send', {
      body: 'too early',
    });
    expect(early).toEqual({ ok: false, error: 'Join a room first' });

    const bad = await client.emitWithAck('room:join', {
      room: 'not valid!',
      username: 'ada',
    });
    expect(bad.ok).toBe(false);
  });

  it('broadcasts presence updates', async () => {
    const ada = await newClient();
    const presence = new Promise<string[]>((resolve) => {
      ada.on('presence:update', ({ users }) => {
        if (users.length === 2) resolve(users);
      });
    });
    await ada.emitWithAck('room:join', { room: 'general', username: 'ada' });

    const grace = await newClient();
    await grace.emitWithAck('room:join', {
      room: 'general',
      username: 'grace',
    });

    expect(await presence).toEqual(['ada', 'grace']);
  });
});

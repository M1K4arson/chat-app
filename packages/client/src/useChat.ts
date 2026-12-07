import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, JoinPayload } from '@chat/shared';
import { createSocket, type ChatSocket } from './socket';

export interface ChatState {
  connected: boolean;
  /** Set once the server has accepted us into a room. */
  session: JoinPayload | null;
  messages: ChatMessage[];
  users: string[];
  error: string | null;
  join: (payload: JoinPayload) => void;
  leave: () => void;
  send: (body: string) => void;
}

export function useChat(): ChatState {
  const socketRef = useRef<ChatSocket | null>(null);
  // The room we *want* to be in. Re-sent after every reconnect.
  const desiredRef = useRef<JoinPayload | null>(null);

  const [connected, setConnected] = useState(false);
  const [session, setSession] = useState<JoinPayload | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const emitJoin = useCallback(() => {
    const socket = socketRef.current;
    const desired = desiredRef.current;
    if (!socket?.connected || !desired) return;

    socket.emit('room:join', desired, (res) => {
      if (res.ok) {
        setSession(desired);
        setMessages(res.history);
        setError(null);
      } else {
        desiredRef.current = null;
        setError(res.error);
      }
    });
  }, []);

  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      emitJoin(); // also covers transparent reconnects
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setError('Cannot reach the server'));
    socket.on('message:new', (message) => {
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    });
    socket.on('presence:update', ({ users: online }) => setUsers(online));

    socket.connect();
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [emitJoin]);

  const join = useCallback(
    (payload: JoinPayload) => {
      desiredRef.current = payload;
      setError(null);
      emitJoin();
    },
    [emitJoin],
  );

  const leave = useCallback(() => {
    const socket = socketRef.current;
    desiredRef.current = null;
    setSession(null);
    setMessages([]);
    setUsers([]);
    // A fresh connection is the simplest way to drop out of the current room.
    socket?.disconnect().connect();
  }, []);

  const send = useCallback((body: string) => {
    socketRef.current?.emit('message:send', { body }, (res) => {
      if (!res.ok) setError(res.error);
    });
  }, []);

  return { connected, session, messages, users, error, join, leave, send };
}

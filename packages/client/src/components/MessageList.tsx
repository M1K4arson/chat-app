import { useEffect, useRef } from 'react';
import type { ChatMessage } from '@chat/shared';

interface Props {
  messages: ChatMessage[];
  /** Username of the current user, used to style their own bubbles. */
  me: string;
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
});

export function MessageList({ messages, me }: Props) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  if (messages.length === 0) {
    return <p className="empty">No messages yet. Say hello!</p>;
  }

  return (
    <ol className="messages">
      {messages.map((m) => (
        <li key={m.id} className={m.username === me ? 'bubble mine' : 'bubble'}>
          {m.username !== me && <span className="author">{m.username}</span>}
          <p>{m.body}</p>
          <time dateTime={m.createdAt}>{timeFormat.format(new Date(m.createdAt))}</time>
        </li>
      ))}
      <div ref={endRef} />
    </ol>
  );
}

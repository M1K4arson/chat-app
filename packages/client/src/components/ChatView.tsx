import type { ChatMessage, JoinPayload } from '@chat/shared';
import { Composer } from './Composer';
import { MessageList } from './MessageList';

interface Props {
  session: JoinPayload;
  connected: boolean;
  messages: ChatMessage[];
  users: string[];
  error: string | null;
  onSend: (body: string) => void;
  onLeave: () => void;
}

export function ChatView({ session, connected, messages, users, error, onSend, onLeave }: Props) {
  return (
    <div className="chat">
      <header>
        <div>
          <h1>#{session.room}</h1>
          <small title={users.join(', ')}>
            {users.length} online
            {users.length > 0 ? `: ${users.join(', ')}` : ''}
          </small>
        </div>
        <div className="header-actions">
          <span className={connected ? 'pill ok' : 'pill warn'}>
            {connected ? 'Connected' : 'Reconnecting…'}
          </span>
          <button type="button" className="secondary" onClick={onLeave}>
            Leave
          </button>
        </div>
      </header>
      <MessageList messages={messages} me={session.username} />
      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}
      <Composer onSend={onSend} disabled={!connected} />
    </div>
  );
}

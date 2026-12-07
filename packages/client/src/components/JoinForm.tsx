import { useState, type FormEvent } from 'react';
import { joinPayloadSchema, LIMITS, type JoinPayload } from '@chat/shared';

interface Props {
  connected: boolean;
  /** Error reported by the server or the socket. */
  error: string | null;
  onJoin: (payload: JoinPayload) => void;
}

const STORAGE_KEY = 'chat:username';

function loadUsername(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return ''; // storage can be blocked (private mode, strict settings)
  }
}

export function JoinForm({ connected, error, onJoin }: Props) {
  const [username, setUsername] = useState(loadUsername);
  const [room, setRoom] = useState('general');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Same schema the server uses, so the client can never send something it rejects.
    const parsed = joinPayloadSchema.safeParse({ username, room });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Check your input');
      return;
    }
    setValidationError(null);
    try {
      localStorage.setItem(STORAGE_KEY, parsed.data.username);
    } catch {
      // ignore: remembering the name is a convenience only
    }
    onJoin(parsed.data);
  };

  const shownError = validationError ?? error;

  return (
    <main className="join">
      <form className="card" onSubmit={handleSubmit}>
        <h1>Join a chat</h1>
        <label>
          Your name
          <input
            value={username}
            maxLength={LIMITS.username}
            autoFocus
            autoComplete="nickname"
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label>
          Room
          <input value={room} maxLength={LIMITS.room} onChange={(e) => setRoom(e.target.value)} />
        </label>
        {shownError && (
          <p className="error" role="alert">
            {shownError}
          </p>
        )}
        <button type="submit" disabled={!connected}>
          {connected ? 'Join' : 'Connecting…'}
        </button>
      </form>
    </main>
  );
}

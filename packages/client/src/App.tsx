import { ChatView } from './components/ChatView';
import { JoinForm } from './components/JoinForm';
import { useChat } from './useChat';

export function App() {
  const chat = useChat();

  if (!chat.session) {
    return <JoinForm connected={chat.connected} error={chat.error} onJoin={chat.join} />;
  }

  return (
    <ChatView
      session={chat.session}
      connected={chat.connected}
      messages={chat.messages}
      users={chat.users}
      error={chat.error}
      onSend={chat.send}
      onLeave={chat.leave}
    />
  );
}

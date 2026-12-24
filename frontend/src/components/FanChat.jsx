import { useState } from "react";
import { MessageSquare, Send } from "lucide-react";

function FanChat({
  messages = [],
  isLoggedIn = false,
  isSending = false,
  onSend,
  error = "",
}) {
  const [text, setText] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    if (!text.trim() || !onSend || !isLoggedIn || isSending) {
      return;
    }

    const success = await onSend(text.trim());

    if (success) {
      setText("");
    }
  }

  return (
    <div className="fan-chat">
      <div className="feed-heading">
        <MessageSquare size={20} aria-hidden="true" />
        <h2>Fan Chat</h2>
      </div>

      <p className="chat-rules">
        Rate limit: 5 messages / 10 seconds
      </p>

      {/* Chat messages */}
      <div
        className="chat-messages"
        role="log"
        aria-label="Fan chat messages"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="chat-empty">
            <MessageSquare size={30} aria-hidden="true" />
            <p>No messages yet. Start the conversation!</p>
          </div>
        ) : (
          messages.map((message) => (
            <article className="chat-message" key={message.id}>
              <strong>{message.user?.name ?? "Fan"}</strong>
              <p>{message.text}</p>
            </article>
          ))
        )}
      </div>

      {/* Chat error */}
      {error && (
        <p className="chat-error" role="alert">
          {error}
        </p>
      )}

      {/* Message input */}
      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          aria-label="Chat message"
          placeholder={
            isLoggedIn
              ? "Type a message..."
              : "Login to join the chat"
          }
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={!isLoggedIn || isSending || !onSend}
        />

        <button
          type="submit"
          className="chat-send"
          disabled={
            !isLoggedIn ||
            !text.trim() ||
            isSending ||
            !onSend
          }
        >
          <Send size={16} aria-hidden="true" />
          {isSending ? "Sending..." : "Send"}
        </button>
      </form>

      <p className="moderation-note">
        Messages are moderated by AI to keep the chat respectful.
      </p>
    </div>
  );
}

export default FanChat;
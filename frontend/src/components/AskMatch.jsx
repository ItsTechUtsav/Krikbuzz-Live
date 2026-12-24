import { useState } from "react";
import { Bot, Send, MessageCircle } from "lucide-react";

const exampleQuestions = [
  "Who is the top scorer?",
  "What are the total runs?",
  "How many wickets have fallen?",
];

function AskMatch({
  onAsk,
  answer = "",
  isLoading = false,
  error = "",
}) {
  const [question, setQuestion] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    if (!question.trim() || !onAsk || isLoading) {
      return;
    }

    await onAsk(question.trim());
  }

  return (
    <div className="ask-match">
      <div className="feed-heading">
        <MessageCircle size={20} aria-hidden="true" />
        <h2>Ask the Match AI</h2>
      </div>

      <p className="ask-description">
        Ask questions about the live match and get answers
        based on actual match data.
      </p>

      {/* Suggested questions */}
      <div className="suggested-questions">
        <h3>Try asking</h3>

        {exampleQuestions.map((item) => (
          <button
            key={item}
            type="button"
            className="suggested-question"
            onClick={() => setQuestion(item)}
            disabled={isLoading}
          >
            {item}
          </button>
        ))}
      </div>

      {/* Question input */}
      <form className="ask-form" onSubmit={handleSubmit}>
        <label htmlFor="match-question">
          Your question
        </label>

        <textarea
          id="match-question"
          placeholder="Ask something about the match..."
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={500}
          rows={3}
          disabled={isLoading}
        />

        <div className="ask-form-footer">
          <span className="character-count">
            {question.length}/500
          </span>

          <button
            type="submit"
            className="ask-button"
            disabled={!question.trim() || isLoading || !onAsk}
          >
            <Send size={16} aria-hidden="true" />
            {isLoading ? "Thinking..." : "Ask AI"}
          </button>
        </div>
      </form>

      {/* AI response */}
      <div className="ask-response" aria-live="polite">
        {isLoading ? (
          <p>Analyzing match data...</p>
        ) : error ? (
          <p className="ask-error" role="alert">
            {error}
          </p>
        ) : answer ? (
          <div className="ai-answer">
            <div className="commentary-label">
              <Bot size={18} aria-hidden="true" />
              <span>AI Answer</span>
            </div>

            <p>{answer}</p>
          </div>
        ) : (
          <div className="ask-empty">
            <Bot size={30} aria-hidden="true" />
            <p>Your AI answer will appear here.</p>
          </div>
        )}
      </div>

      <p className="ai-disclaimer">
        Answers are based on available match data.
      </p>
    </div>
  );
}

export default AskMatch;
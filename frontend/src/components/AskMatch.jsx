import { useState, useRef, useEffect } from "react";
import {
  Bot,
  Send,
  MessageCircle,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from "lucide-react";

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
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  const recognitionRef = useRef(null);

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const canSpeak = "speechSynthesis" in window;

  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;

      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
        recognitionRef.current = null;
      }

      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function handleVoiceInput() {
    setVoiceError("");

    if (!SpeechRecognition) {
      setVoiceError(
        "Voice input is not supported. Please type your question."
      );
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript.trim().slice(0, 500));
    };

    recognition.onerror = (event) => {
      if (event.error !== "aborted") {
        setVoiceError(
          event.error === "not-allowed"
            ? "Microphone permission denied. You can still type your question."
            : "Could not capture your voice. Please try again."
        );
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setIsListening(false);
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setVoiceError("Unable to start the microphone.");
    }
  }

  function handleSpeakAnswer() {
    if (!canSpeak || !answer) return;

    const synthesis = window.speechSynthesis;

    if (isSpeaking) {
      synthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    synthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(
      answer.replace(/[*#`]/g, "")
    );

    utterance.lang = "en-IN";
    utterance.rate = 1;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    synthesis.speak(utterance);
  }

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
            type="button"
            className={`voice-button ${isListening ? "listening" : ""}`}
            onClick={handleVoiceInput}
            disabled={isLoading || !SpeechRecognition}
            aria-pressed={isListening}
          >
            {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            {isListening ? "Stop" : "Speak"}
          </button>

          <button
            type="submit"
            className="ask-button"
            disabled={!question.trim() || isLoading || isListening || !onAsk}
          >
            <Send size={16} aria-hidden="true" />
            {isLoading ? "Thinking..." : "Ask AI"}
          </button>
        </div>
      </form>

      {isListening && (
        <p className="voice-status" role="status">
          Listening... Speak your question.
        </p>
      )}

      {voiceError && (
        <p className="voice-error" role="alert">
          {voiceError}
        </p>
      )}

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

              {canSpeak && (
                <button
                  type="button"
                  className="voice-play-button"
                  onClick={handleSpeakAnswer}
                  aria-pressed={isSpeaking}
                >
                  {isSpeaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  {isSpeaking ? "Stop" : "Listen"}
                </button>
              )}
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
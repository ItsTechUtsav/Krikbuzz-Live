
import { useState, useEffect, useRef } from "react";
import { getMatches, getBalls, getChatMessages } from "../services/match.service";
import { WS_BASE_URL } from "../config/api";

// Merge chat history and live messages without duplicates
function mergeChatMessages(existing, incoming) {
  const messages = new Map();

  for (const message of [...existing, ...incoming]) {
    if (message?.id) {
      messages.set(message.id, message);
    }
  }

  return Array.from(messages.values())
    .sort(
      (a, b) =>
        new Date(a.createdAt) - new Date(b.createdAt)
    )
    .slice(-100);
}
export function useLiveMatch() {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatError, setChatError] = useState("");
  const [chatLoading, setChatLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [connectionStatus, setConnectionStatus] =
    useState("connecting");

  const lastSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    async function loadMatch() {
      try {
        const matchData = await getMatches();

        const demoMatch = matchData.matches.find(
          (item) => item.slug === "demo"
        );

        if (!demoMatch) {
          throw new Error("Demo match not found");
        }

        const ballData = await getBalls(demoMatch.slug, 0);

        if (cancelled) return;

        // Store the last received ball sequence
        const initialBalls = ballData.balls;

        lastSeqRef.current =
          initialBalls.length > 0
            ? initialBalls[initialBalls.length - 1].seq
            : 0;

        setBalls(initialBalls);
        setMatch(demoMatch);
      } catch (error) {
        if (!cancelled) {
          setError(error.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadMatch();

    return () => {
      cancelled = true;
    };
  }, []);

  // Connect to the live match WebSocket
  useEffect(() => {
    if (!match) return;

    let socket;
    let reconnectTimer;
    let stopped = false;
    let reconnectDelay = 1000;

    function connect() {
      if (stopped) return;

      const matchId = encodeURIComponent(match.slug);

      socket = new WebSocket(
        `${WS_BASE_URL}/ws?matchId=${matchId}&since=${lastSeqRef.current}`
      );

      socket.onopen = async () => {
  if (stopped) return;

  setConnectionStatus("connected");
  reconnectDelay = 1000;

  // Load chat history on initial connection and reconnection
  try {
    const data = await getChatMessages(match.slug);

    if (stopped) return;

    setChatMessages((previous) =>
      mergeChatMessages(previous, data.messages ?? [])
    );

    setChatError("");
  } catch (error) {
    if (!stopped) {
      setChatError(error.message);
    }
  } finally {
    if (!stopped) {
      setChatLoading(false);
    }
  }
};

      socket.onmessage = (event) => {
        if (stopped) return;

        try {
          const message = JSON.parse(event.data);

      // Receive live fan chat messages
if (message.type === "chat") {
  const chatMessage = message.message;

  if (
    !chatMessage ||
    typeof chatMessage.id !== "string" ||
    typeof chatMessage.text !== "string"
  ) {
    return;
  }

  setChatMessages((previous) =>
    mergeChatMessages(previous, [chatMessage])
  );

  return;
}

// Attach AI commentary to the corresponding ball
if (message.type === "commentary") {
  const { ballId, seq, commentary } = message;

  if (
    typeof ballId !== "string" ||
    !Number.isSafeInteger(seq) ||
    typeof commentary !== "string" ||
    !commentary.trim()
  ) {
    return;
  }

  setBalls((previousBalls) =>
    previousBalls.map((ball) =>
      ball.id === ballId && ball.seq === seq
        ? { ...ball, commentary }
        : ball
    )
  );

  return;
}

// Process only ball events below
if (message.type !== "ball") return;

          const { seq, ball } = message;

          if (!Number.isSafeInteger(seq) || !ball || ball.seq !== seq) {
            return;
          }

          // Ignore duplicate deliveries
          if (seq <= lastSeqRef.current) return;

          // Reconnect if a delivery is missing
          if (seq !== lastSeqRef.current + 1) {
            socket.close();
            return;
          }

          lastSeqRef.current = seq;

          setBalls((previousBalls) => [
            ...previousBalls,
            ball,
          ]);
        } catch (error) {
          console.error("Invalid WebSocket message:", error);
        }
      };

      socket.onerror = () => {
        if (!stopped) socket.close();
      };

      socket.onclose = () => {
        if (stopped) return;

        setConnectionStatus("reconnecting");

        reconnectTimer = setTimeout(connect, reconnectDelay);

        reconnectDelay = Math.min(reconnectDelay * 2, 10000);
      };
    }

    connect();

    return () => {
      stopped = true;
      clearTimeout(reconnectTimer);

      if (socket) socket.close();
    };
  }, [match]);

  return {
  match,
  balls,
  isLoading,
  error,
  connectionStatus,
  chatMessages,
  chatError,
  chatLoading,
};
}

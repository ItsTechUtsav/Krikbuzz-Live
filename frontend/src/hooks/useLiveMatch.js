import { useState, useEffect, useRef } from "react";
import {
  getMatches,
  getBalls,
  getChatMessages,
} from "../services/match.service";
import { WS_BASE_URL } from "../config/api";

function mergeChatMessages(existing, incoming) {
  const messages = new Map();

  for (const message of [...existing, ...incoming]) {
    if (message?.id) {
      messages.set(message.id, message);
    }
  }

  return Array.from(messages.values())
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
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

  const [connectionStatus, setConnectionStatus] = useState("connecting");

  const lastSeqRef = useRef(0);
  const currentCycleRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMatch() {
      try {
        const matchData = await getMatches();

        const demoMatch = matchData.matches.find(
          (item) => item.slug === "demo",
        );

        if (!demoMatch) {
          throw new Error("Demo match not found");
        }

        const ballData = await getBalls(demoMatch.slug, 0, true);

        if (cancelled) return;

        const initialBalls = ballData.balls;
        const latestBall = initialBalls[initialBalls.length - 1];

        lastSeqRef.current = latestBall?.seq ?? 0;

        currentCycleRef.current =
          latestBall?.cycleNumber ?? demoMatch.cycleNumber;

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

  useEffect(() => {
    if (!match) return;

    let socket;
    let reconnectTimer;
    let stopped = false;
    let reconnectDelay = 1000;
    let chatRequestId = 0;

    async function loadChatHistory() {
      const requestId = ++chatRequestId;
      const requestedCycle = currentCycleRef.current;

      setChatLoading(true);

      try {
        const data = await getChatMessages(match.slug);

        if (
          stopped ||
          requestId !== chatRequestId ||
          requestedCycle !== currentCycleRef.current
        ) {
          return;
        }

        const currentMessages = (data.messages ?? []).filter(
          (message) => message.cycleNumber === requestedCycle,
        );

        setChatMessages((previous) =>
          mergeChatMessages(
            previous.filter(
              (message) => message.cycleNumber === requestedCycle,
            ),
            currentMessages,
          ),
        );

        setChatError("");
      } catch (error) {
        if (!stopped && requestId === chatRequestId) {
          setChatError(error.message);
        }
      } finally {
        if (!stopped && requestId === chatRequestId) {
          setChatLoading(false);
        }
      }
    }

    function connect() {
      if (stopped) return;

      const matchId = encodeURIComponent(match.slug);

      socket = new WebSocket(
        `${WS_BASE_URL}/ws?matchId=${matchId}&since=${lastSeqRef.current}`,
      );

      socket.onopen = () => {
        if (stopped) return;

        setConnectionStatus("connected");
        reconnectDelay = 1000;

        void loadChatHistory();
      };

      socket.onmessage = (event) => {
        if (stopped) return;

        try {
          const message = JSON.parse(event.data);

          if (message.type === "chat") {
            const chatMessage = message.message;

            if (
              !chatMessage ||
              typeof chatMessage.id !== "string" ||
              typeof chatMessage.text !== "string" ||
              chatMessage.cycleNumber !== currentCycleRef.current
            ) {
              return;
            }

            setChatMessages((previous) =>
              mergeChatMessages(previous, [chatMessage]),
            );

            return;
          }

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
                  : ball,
              ),
            );

            return;
          }

          if (message.type !== "ball") return;

          const { seq, ball } = message;

          if (!Number.isSafeInteger(seq) || !ball || ball.seq !== seq) {
            return;
          }

          if (seq <= lastSeqRef.current) return;

          if (seq !== lastSeqRef.current + 1) {
            socket.close();
            return;
          }

          lastSeqRef.current = seq;

          if (
            Number.isSafeInteger(ball.cycleNumber) &&
            ball.cycleNumber !== currentCycleRef.current
          ) {
            currentCycleRef.current = ball.cycleNumber;

            setChatMessages([]);
            setChatError("");

            void loadChatHistory();
          }

          setBalls((previousBalls) => [...previousBalls, ball]);
        } catch (error) {
          console.error("Invalid WebSocket message:", error);
        }
      };

      socket.onerror = () => {
        if (!stopped) socket.close();
      };

      socket.onclose = () => {
        if (stopped) return;

        chatRequestId += 1;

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

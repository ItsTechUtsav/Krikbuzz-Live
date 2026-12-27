
import { useState, useEffect } from "react";
import "./App.css";
import {
  ClipboardList,
  Radio,
  TrendingUp,
  MessageSquare,
  MessageCircle,
} from "lucide-react";

import LiveFeed from "./components/LiveFeed";
import MatchScorecard from "./components/MatchScorecard";
import Predictions from "./components/Predictions";
import Leaderboard from "./components/Leaderboard";
import FanChat from "./components/FanChat";
import AskMatch from "./components/AskMatch";
import AuthModal from "./components/AuthModal";
import { signup, login } from "./services/auth.service";
import { sendChatMessage, askMatch } from "./services/match.service";
import { useLiveMatch } from "./hooks/useLiveMatch";
import { usePredictions } from "./hooks/usePredictions";
import { getDisplayMatchNumber } from "./utils/matchNumber";

const tabs = [
  { name: "Scorecard", icon: ClipboardList },
  { name: "Live Feed", icon: Radio },
  { name: "Predictions", icon: TrendingUp },
  { name: "Fan Chat", icon: MessageSquare },
  { name: "Ask Match", icon: MessageCircle },
];

// Read and validate the saved authentication session
function getSavedSession() {
  try {
    const savedSession = sessionStorage.getItem("krikbuzz_session");

    if (!savedSession) return null;

    const session = JSON.parse(savedSession);

    if (!session.user || !session.token) return null;

    const payload = session.token
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const decoded = JSON.parse(atob(payload));

    if (
      !Number.isFinite(decoded.exp) ||
      decoded.exp * 1000 <= Date.now()
    ) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

function App() {
  const [activeTab, setActiveTab] = useState("Live Feed");
  const [showAuth, setShowAuth] = useState(false);

  const [user, setUser] = useState(
    () => getSavedSession()?.user ?? null
  );

  const [token, setToken] = useState(
    () => getSavedSession()?.token ?? null
  );

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatSendError, setChatSendError] = useState("");
  // Ask Match AI state
  const [askAnswer, setAskAnswer] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState("");

  const {
  match,
  balls,
  isLoading,
  error,
  connectionStatus,
  chatMessages,
  chatError,
  chatLoading,
} = useLiveMatch();


  // Manage live predictions and leaderboard
const {
  predictionWindow,
  leaderboard,
  isLoading: predictionsLoading,
  isSubmitting: predictionSubmitting,
  error: predictionError,
  success: predictionSuccess,
  predict,
} = usePredictions(
  match?.slug,
  token,
  activeTab === "Predictions" ||
    activeTab === "Live Feed"
);

// Handle prediction submission
async function handlePredict(bucket) {
  if (!user || !token) {
    setShowAuth(true);
    return;
  }

  if (user.role !== "FAN") {
    return;
  }

  await predict(bucket);
}

  // Calculate live scoreboard data
  const latestBall =
    balls.length > 0 ? balls[balls.length - 1] : null;

  // Get balls belonging to the current innings
  const inningsBalls = latestBall
    ? balls.filter(
        (ball) => ball.inningsId === latestBall.inningsId
      )
    : [];

  // Calculate total runs
  const totalRuns = inningsBalls.reduce(
    (total, ball) => total + ball.totalRuns,
    0
  );

  // Calculate total wickets
  const totalWickets = inningsBalls.reduce(
    (total, ball) => total + ball.wickets,
    0
  );

  // Count only legal deliveries
  const legalBalls = inningsBalls.filter(
    (ball) => ball.isLegal
  ).length;

  // Calculate overs
  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  // Calculate current run rate
  const crr =
    legalBalls > 0
      ? ((totalRuns * 6) / legalBalls).toFixed(2)
      : "0.00";

  // Calculate current T10 match context
  const battingTeam = latestBall?.battingTeam;

  const battingTeamShort =
    battingTeam === "India"
      ? "IND"
      : battingTeam === "Australia"
        ? "AUS"
        : battingTeam || "--";

  const cycleNumber =
    latestBall?.cycleNumber ?? match?.cycleNumber;

  const inningsNumber = latestBall?.inningsNumber;

  const isChase = inningsNumber === 2;

  // Get first innings deliveries from the same match cycle
  const firstInningsBalls = isChase
    ? balls.filter(
        (ball) =>
          ball.cycleNumber === cycleNumber &&
          ball.inningsNumber === 1
      )
    : [];

  const firstInningsRuns = firstInningsBalls.reduce(
    (sum, ball) => sum + ball.totalRuns,
    0
  );

  const target =
    isChase && firstInningsBalls.length > 0
      ? firstInningsRuns + 1
      : null;

  const remainingBalls = Math.max(0, 60 - legalBalls);

  const runsRequired =
    target !== null
      ? Math.max(0, target - totalRuns)
      : null;

  const rrr =
    runsRequired === null
      ? "--"
      : runsRequired === 0
        ? "0.00"
        : remainingBalls > 0 && totalWickets < 10
          ? ((runsRequired * 6) / remainingBalls).toFixed(2)
          : "--";

  // Generate a live match summary
  let matchSummary = "Waiting for live match data...";

  if (latestBall) {
    if (!isChase) {
      matchSummary =
        legalBalls >= 60 || totalWickets >= 10
          ? "First innings completed"
          : `${battingTeam} batting · First innings`;
    } else if (target === null) {
      matchSummary = "Chase in progress";
    } else if (runsRequired === 0) {
      matchSummary =
        `${battingTeam} won by ${10 - totalWickets} wickets`;
    } else if (remainingBalls === 0 || totalWickets >= 10) {
      matchSummary =
        totalRuns === firstInningsRuns
          ? "Match tied"
          : `${latestBall.bowlingTeam} won by ${
              firstInningsRuns - totalRuns
            } runs`;
    } else {
      matchSummary =
        `${battingTeam} need ${runsRequired} runs ` +
        `from ${remainingBalls} balls`;
    }
  }

  // Get all deliveries of the latest over
  const currentOverBalls = latestBall
    ? inningsBalls.filter(
        (ball) => ball.overNumber === latestBall.overNumber
      )
    : [];


  // Automatically clear an expired session
  useEffect(() => {
    if (!token) return;

    function checkTokenExpiry() {
      if (!getSavedSession()) {
        sessionStorage.removeItem("krikbuzz_session");

        setUser(null);
        setToken(null);
        setAuthError("");
      }
    }

    const interval = setInterval(checkTokenExpiry, 30000);

    return () => clearInterval(interval);
  }, [token]);

  // Handle login and signup
  async function handleAuthenticate(mode, credentials) {
    setAuthLoading(true);
    setAuthError("");

    try {
      const data =
        mode === "signup"
          ? await signup(credentials)
          : await login(credentials);

      sessionStorage.setItem(
        "krikbuzz_session",
        JSON.stringify({
          user: data.user,
          token: data.token,
        })
      );

      setUser(data.user);
      setToken(data.token);
      setShowAuth(false);
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  // Send an authenticated fan chat message
async function handleSendChat(text) {
  if (chatSending) return false;

  setChatSendError("");

  if (!user || !token) {
    setShowAuth(true);
    return false;
  }

  if (user.role !== "FAN") {
    setChatSendError("Only fans can send chat messages.");
    return false;
  }

  if (!match || connectionStatus !== "connected") {
    setChatSendError("Please wait for the live connection.");
    return false;
  }

  setChatSending(true);

  try {
    await sendChatMessage(match.slug, text, token);

    return true;
  } catch (error) {
    if (error.status === 422) {
      setChatSendError(
        "Message blocked by AI moderation. Please keep the chat respectful."
      );
    } else if (error.status === 429) {
      setChatSendError(
        "Too many messages. Please wait a few seconds."
      );
    } else if (error.status === 401) {
      setChatSendError(
        "Your session has expired. Please log in again."
      );
    } else {
      setChatSendError(error.message);
    }

    return false;
  } finally {
    setChatSending(false);
  }
}

// Ask AI a question about the live match
async function handleAskMatch(question) {
  if (askLoading) return;

  setAskError("");
  setAskAnswer("");

  if (!match) {
    setAskError("Match is currently unavailable.");
    return;
  }

  const cleanQuestion = question.trim();

  if (!cleanQuestion || cleanQuestion.length > 500) {
    setAskError("Please enter a valid question.");
    return;
  }

  setAskLoading(true);

  try {
    const data = await askMatch(
      match.slug,
      cleanQuestion
    );

    if (
      typeof data.answer !== "string" ||
      !data.answer.trim()
    ) {
      throw new Error("No answer received from AI.");
    }

    setAskAnswer(data.answer);
  } catch (error) {
    if (error.status === 429) {
      setAskError(
        "AI service is busy. Please try again later."
      );
    } else if (
      error.status === 500 ||
      error.status === 503
    ) {
      setAskError(
        "AI service is temporarily unavailable. Please try again later."
      );
    } else {
      setAskError(error.message);
    }
  } finally {
    setAskLoading(false);
  }
}

  // Clear the current user session
  function handleLogout() {
    sessionStorage.removeItem("krikbuzz_session");

    setUser(null);
    setToken(null);
    setAuthError("");
  }

  return (
    <div
      className={`app ${
        activeTab === "Live Feed"
          ? "app-live-dashboard"
          : ""
      }`}
    >
      {/* Website header */}
      <header className="header">
        <div className="header-content">
          <h1 className="brand">
            Krikbuzz <span>Live</span>
          </h1>

          {user && token ? (
            <div className="user-profile">
              <div className="user-info">
                <span className="user-name">{user.name}</span>
                <span className="user-role">{user.role}</span>
              </div>

              <button
                type="button"
                className="login-button"
                onClick={handleLogout}
              >
                Logout
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="login-button"
              onClick={() => setShowAuth(true)}
            >
              Login
            </button>
          )}
        </div>
      </header>

      <main className="match-centre">
        {/* Match information */}
        <section className="match-header">
          <div className="match-info">
            {match?.status === "LIVE" && (
              <span className="live-badge">LIVE</span>
            )}

            <span>
              T10 · Demo Match
              {cycleNumber ? ` #${getDisplayMatchNumber(cycleNumber)}` : ""}
            </span>

            <span
              className={`connection-status ${connectionStatus}`}
              role="status"
            >
              {connectionStatus === "connected"
                ? "Connected"
                : connectionStatus === "reconnecting"
                  ? "Reconnecting..."
                  : "Connecting..."}
            </span>
          </div>

          <h2>
            {isLoading
              ? "Loading match..."
              : match
                ? `${match.teamA} vs ${match.teamB}`
                : "Match unavailable"}
          </h2>

          <p role={error ? "alert" : undefined}>
            {error || "Live Cricket Match Centre"}
          </p>
        </section>

        {/* Live scoreboard */}
        <section className="scoreboard">
          <div className="score-main">
            <div className="batting-score">
              <h3>{battingTeamShort}</h3>

              <strong>
                {latestBall
                  ? `${totalRuns}/${totalWickets}`
                  : "--/--"}
              </strong>

              <span>({latestBall ? overs : "--"}/10 Ov)</span>
            </div>

            <div className="score-stats">
              <span>CRR: {latestBall ? crr : "--"}</span>

              <span>RRR: {rrr}</span>

              {target !== null && (
                <span>Target: {target}</span>
              )}
            </div>

            <p className="match-summary">
              {matchSummary}
            </p>
          </div>

          <div className="player-details">
            <p>Batter: {latestBall?.batterName ?? "--"}</p>
            <p>Non-striker: {latestBall?.nonStrikerName ?? "--"}</p>
            <p>Bowler: {latestBall?.bowlerName ?? "--"}</p>
          </div>

          <div className="current-over">
            <span>Current Over:</span>

            <div className="over-balls">
              {currentOverBalls.map((ball) => (
                <span
                  key={ball.seq}
                  className={`ball-result ${
                    ball.wickets > 0
                      ? "wicket"
                      : ball.extraRuns > 0
                        ? "extra"
                        : ball.batterRuns === 4 || ball.batterRuns === 6
                          ? "boundary"
                          : ""
                  }`}
                >
                  {ball.wickets > 0
                    ? "W"
                    : ball.extraType === "WIDE"
                      ? "Wd"
                      : ball.extraType === "NO_BALL"
                        ? "Nb"
                        : ball.totalRuns}
                </span>
              ))}

              {Array.from({
                length: Math.max(
                  0,
                  6 - currentOverBalls.filter((ball) => ball.isLegal).length
                ),
              }).map((_, index) => (
                <span
                  key={`empty-${index}`}
                  className="ball-result"
                >
                  –
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Match navigation */}
        <nav className="match-tabs" aria-label="Match navigation">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`tab ${activeTab === name ? "active" : ""}`}
              onClick={() => setActiveTab(name)}
              aria-pressed={activeTab === name}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{name}</span>
            </button>
          ))}
        </nav>

        {/* Selected section */}
        <section
          className={`tab-content ${
            activeTab === "Live Feed"
              ? "dashboard-content"
              : ""
          }`}
        >
          {activeTab === "Live Feed" && (
  <div className="live-dashboard">
    <LiveFeed
      balls={balls
        .filter((ball) => ball.cycleNumber === cycleNumber)
        .slice(-50)
        .reverse()}
    />

    {/* Quick prediction panel */}
    <section className="quick-panel quick-predictions">
      <Predictions
        compact={true}
        fanEntry={
  user
    ? leaderboard.find(
        (entry) => entry.userId === user.id
      ) ?? null
    : null
}
        over={predictionWindow?.displayOver ?? null}
        isLocked={
          !predictionWindow ||
          predictionWindow.status !== "OPEN" ||
          predictionSubmitting ||
          predictionsLoading ||
          connectionStatus !== "connected" ||
          Boolean(user && user.role !== "FAN")
        }
        selectedBucket={
          predictionWindow?.selectedBucket ?? null
        }
        onPredict={handlePredict}
      />

      {predictionsLoading && (
        <p role="status">Loading predictions...</p>
      )}

      {predictionSubmitting && (
        <p role="status">Submitting prediction...</p>
      )}

      {predictionError && (
        <p role="alert">{predictionError}</p>
      )}

      {predictionSuccess && (
        <p role="status">{predictionSuccess}</p>
      )}

    </section>

    {/* Quick fan chat panel */}
    <section className="quick-panel quick-chat">
      {chatLoading && (
        <p role="status">Loading chat...</p>
      )}

      <FanChat
        cycleNumber={cycleNumber}
        compact={true}
  messages={chatMessages}
        isLoggedIn={Boolean(
          user && token && user.role === "FAN"
        )}
        isSending={chatSending}
        onSend={
          connectionStatus === "connected"
            ? handleSendChat
            : undefined
        }
        error={chatSendError || chatError}
      />

      {!user && (
        <button
          type="button"
          className="quick-panel-link"
          onClick={() => setShowAuth(true)}
        >
          Login to join the chat
        </button>
      )}

    </section>

    {/* Quick Ask Match panel */}
    <details className="quick-panel quick-ask">
      <summary>
        <MessageCircle size={16} aria-hidden="true" />
        <span>Ask the Match AI</span>
      </summary>

      <AskMatch
        onAsk={match ? handleAskMatch : undefined}
        answer={askAnswer}
        isLoading={askLoading}
        error={askError}
      />
    </details>
  </div>
)}

          {activeTab === "Scorecard" && (
  <MatchScorecard
    matchId={match?.slug}
    cycleNumber={cycleNumber}
    inningsNumber={inningsNumber}
    balls={balls}
  />
)}

          {activeTab === "Predictions" && (
  <>
    {predictionsLoading && (
      <p role="status">Loading predictions...</p>
    )}

    {!user && (
      <p>Please log in to submit your prediction.</p>
    )}

    {user && user.role !== "FAN" && (
      <p>Only fans can submit predictions.</p>
    )}

    {predictionWindow && (
      <p>
        Match #{getDisplayMatchNumber(predictionWindow.cycleNumber)}
        {" · "}
        Innings {predictionWindow.innings}
      </p>
    )}

    <Predictions
      over={predictionWindow?.displayOver ?? null}
      isLocked={
        !predictionWindow ||
        predictionWindow.status !== "OPEN" ||
        predictionSubmitting ||
        predictionsLoading ||
        connectionStatus !== "connected" ||
        Boolean(user && user.role !== "FAN")
      }
      selectedBucket={
        predictionWindow?.selectedBucket ?? null
      }
      onPredict={handlePredict}
    />

    {predictionSubmitting && (
      <p role="status">Submitting prediction...</p>
    )}

    {predictionError && (
      <p role="alert">{predictionError}</p>
    )}

    {predictionSuccess && (
      <p role="status">{predictionSuccess}</p>
    )}

    <Leaderboard entries={leaderboard} />
  </>
)}

          {activeTab === "Fan Chat" && (
  <>
    {chatLoading && (
      <p role="status">Loading chat messages...</p>
    )}

    {!user && (
      <button
        type="button"
        className="login-button"
        onClick={() => setShowAuth(true)}
      >
        Login to join the chat
      </button>
    )}

    {user && user.role !== "FAN" && (
      <p>Only fans can send chat messages.</p>
    )}

    {connectionStatus !== "connected" && (
      <p role="status">
        Waiting for live chat connection...
      </p>
    )}

    <FanChat
      cycleNumber={cycleNumber}
      messages={chatMessages}
      isLoggedIn={Boolean(
        user &&
        token &&
        user.role === "FAN"
      )}
      isSending={chatSending}
      onSend={
        connectionStatus === "connected"
          ? handleSendChat
          : undefined
      }
      error={chatSendError || chatError}
    />
  </>
)}

          {activeTab === "Ask Match" && (
  <AskMatch
    onAsk={match ? handleAskMatch : undefined}
    answer={askAnswer}
    isLoading={askLoading}
    error={askError}
  />
)}
        </section>
      </main>

      {/* Authentication modal */}
      {showAuth && (
        <AuthModal
          onClose={() => {
            setShowAuth(false);
            setAuthError("");
          }}
          onAuthenticate={handleAuthenticate}
          isLoading={authLoading}
          error={authError}
        />
      )}
    </div>
  );
}

export default App;

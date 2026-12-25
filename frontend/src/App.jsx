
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
import Scorecard from "./components/Scorecard";
import Predictions from "./components/Predictions";
import Leaderboard from "./components/Leaderboard";
import FanChat from "./components/FanChat";
import AskMatch from "./components/AskMatch";
import AuthModal from "./components/AuthModal";
import { signup, login } from "./services/auth.service";
import { useLiveMatch } from "./hooks/useLiveMatch";
import {
  calculateBattingStats,
  calculateBowlingStats,
  calculateExtras,
} from "./utils/scorecard";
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

  const {
    match,
    balls,
    isLoading,
    error,
    connectionStatus,
  } = useLiveMatch();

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

  // Get all deliveries of the latest over
const currentOverBalls = latestBall
  ? inningsBalls.filter(
      (ball) => ball.overNumber === latestBall.overNumber
    )
  : [];

  // Calculate batting, bowling and extras statistics
const battingStats = calculateBattingStats(inningsBalls);

const bowlingStats = calculateBowlingStats(inningsBalls);

const extras = calculateExtras(inningsBalls);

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

  // Clear the current user session
  function handleLogout() {
    sessionStorage.removeItem("krikbuzz_session");

    setUser(null);
    setToken(null);
    setAuthError("");
  }

  return (
    <div className="app">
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

            <span>Demo Match</span>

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
              <h3>IND</h3>

              <strong>
                {latestBall
                  ? `${totalRuns}/${totalWickets}`
                  : "--/--"}
              </strong>

              <span>({latestBall ? overs : "--"} Ov)</span>
            </div>

            <div className="score-stats">
              <span>CRR: {latestBall ? crr : "--"}</span>
              <span>RRR: --</span>
            </div>

            <p className="match-summary">
              {latestBall
                ? "Live match in progress"
                : "Waiting for live match data..."}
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
        <section className="tab-content">
          {activeTab === "Live Feed" && (
            <LiveFeed balls={balls.slice(-50).reverse()} />
          )}

          {activeTab === "Scorecard" && (
  <Scorecard
    batters={battingStats}
    bowlers={bowlingStats}
    extras={extras}
  />
)}

          {activeTab === "Predictions" && (
            <>
              <Predictions />
              <Leaderboard />
            </>
          )}

          {activeTab === "Fan Chat" && <FanChat />}

          {activeTab === "Ask Match" && <AskMatch />}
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

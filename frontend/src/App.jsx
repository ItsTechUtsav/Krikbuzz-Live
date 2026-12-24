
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
            <span className="live-badge">LIVE</span>
            <span>Demo Match</span>
          </div>

          <h2>India vs Australia</h2>
          <p>Live Cricket Match Centre</p>
        </section>

        {/* Live scoreboard */}
        <section className="scoreboard">
          <div className="score-main">
            <div className="batting-score">
              <h3>IND</h3>
              <strong>--/--</strong>
              <span>(-- Ov)</span>
            </div>

            <div className="score-stats">
              <span>CRR: --</span>
              <span>RRR: --</span>
            </div>

            <p className="match-summary">
              Waiting for live match data...
            </p>
          </div>

          <div className="player-details">
            <p>Batter: --</p>
            <p>Bowler: --</p>
          </div>

          <div className="current-over">
            <span>Current Over:</span>

            <div className="over-balls">
              <span className="ball-result">–</span>
              <span className="ball-result">–</span>
              <span className="ball-result">–</span>
              <span className="ball-result">–</span>
              <span className="ball-result">–</span>
              <span className="ball-result">–</span>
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
          {activeTab === "Live Feed" && <LiveFeed />}

          {activeTab === "Scorecard" && <Scorecard />}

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

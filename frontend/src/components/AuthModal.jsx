import { useState, useRef, useEffect } from "react";
import { X, UserRound } from "lucide-react";

function AuthModal({
  onClose,
  onAuthenticate,
  isLoading = false,
  error = "",
}) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const dialogRef = useRef(null);
  const isSignup = mode === "signup";

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.close();
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!onAuthenticate || isLoading) {
      return;
    }

    const credentials = {
      email: email.trim(),
      password,
    };

    if (isSignup) {
      credentials.name = name.trim();
    }

    await onAuthenticate(mode, credentials);
  }

  function switchMode() {
    setMode(isSignup ? "login" : "signup");
    setPassword("");
  }

  return (
    <dialog
      ref={dialogRef}
      className="auth-modal"
      aria-labelledby="auth-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        type="button"
        className="auth-close"
        aria-label="Close authentication"
        onClick={onClose}
      >
        <X size={22} aria-hidden="true" />
      </button>

      <div className="auth-heading">
        <UserRound size={32} aria-hidden="true" />

        <h2 id="auth-title">
          {isSignup ? "Create Account" : "Welcome Back"}
        </h2>

        <p>
          {isSignup
            ? "Join the Krikbuzz Live community."
            : "Login to predictions and fan chat."}
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit}>
        {isSignup && (
          <div className="form-field">
            <label htmlFor="auth-name">Full Name</label>

            <input
              id="auth-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              placeholder="Enter your name"
              required
            />
          </div>
        )}

        <div className="form-field">
          <label htmlFor="auth-email">Email</label>

          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="Enter your email"
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="auth-password">Password</label>

          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={
              isSignup ? "new-password" : "current-password"
            }
            placeholder="Enter your password"
            required
          />
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="auth-submit"
          disabled={isLoading || !onAuthenticate}
        >
          {isLoading
            ? "Please wait..."
            : isSignup
              ? "Create Account"
              : "Login"}
        </button>
      </form>

      <div className="auth-switch">
        <span>
          {isSignup
            ? "Already have an account?"
            : "Don't have an account?"}
        </span>

        <button
          type="button"
          onClick={switchMode}
          disabled={isLoading}
        >
          {isSignup ? "Login" : "Sign Up"}
        </button>
      </div>
    </dialog>
  );
}

export default AuthModal;
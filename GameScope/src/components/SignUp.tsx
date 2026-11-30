
import React, { useState } from "react";
import type { Mode } from "../type";
import { signUp } from "../api";
import logo from "../img/gamescope-logo-light.png";
import PongLogo from "./PongLogo";
import "./SignIn.css";

interface SignUpProps {
  darkMode: boolean;
  onSignUp: (
    email: string,
    password: string,
    selectedMode: Mode
  ) => void;
  onBack: () => void;
  mode: Mode;
}

const STRENGTH_LABELS = ["", "Weak", "Fair", "Good", "Strong"];

function SignUp({
  onSignUp,
  onBack,
  mode,
}: SignUpProps) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [selectedMode, setSelectedMode] = useState<Mode>(mode);
  const [organizationName, setOrganizationName] = useState("");
  const [organizationEmail, setOrganizationEmail] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDeveloper = selectedMode === "developer";

  // Calculate password strength.
  const getPasswordStrength = () => {
    if (!password) return 0;

    let score = 0;

    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    return score;
  };

  const passwordStrength = getPasswordStrength();

  // Submit registration to the Python backend.
  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (isSubmitting) return;

    const cleanUsername = username.trim();
    const cleanEmail = email.trim();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
      setError("Username must be between 3 and 30 characters.");
      return;
    }

    if (!/^[A-Za-z0-9_]+$/.test(cleanUsername)) {
      setError(
        "Username can only contain letters, numbers, and underscores."
      );
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!acceptedTerms) {
      setError("Please accept the terms and conditions.");
      return;
    }

    if (isDeveloper) {
      if (!organizationName.trim()) {
        setError("Please enter your organization name.");
        return;
      }

      if (!organizationEmail.trim()) {
        setError("Please enter your organization email.");
        return;
      }

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organizationEmail.trim())
      ) {
        setError("Please enter a valid organization email.");
        return;
      }
    }

    setError("");
    setIsSubmitting(true);

    try {
      // Create the account in MySQL through FastAPI.
      await signUp({
        username: cleanUsername,
        email: cleanEmail,
        password,
        mode: isDeveloper ? "developer" : "player",
        ...(isDeveloper && {
          organization_name: organizationName.trim(),
          organization_email: organizationEmail.trim(),
        }),
      });

      // Continue into the existing GameScope app flow.
      onSignUp(cleanEmail, password, selectedMode);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create your account. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    // Green for players, purple for developers, from the role picked below
    <main
      className={`signin-page ${
        isDeveloper ? "signin-dev" : "signin-player"
      }`}
    >
      <section className="signin-card" aria-labelledby="signup-title">
        <button
          type="button"
          className="signin-back"
          onClick={onBack}
          disabled={isSubmitting}
        >
          ← Back to Sign In
        </button>

        <PongLogo src={logo} />

        <h1 id="signup-title">CREATE YOUR ACCOUNT</h1>

        <p className="signin-subtitle">
          {isDeveloper
            ? "Developer access opens once a GameScope admin verifies your organization."
            : "Join GameScope and discover your next gaming experience."}
        </p>

        <div
          className="signin-roles"
          role="group"
          aria-label="Create account as"
        >
          <button
            type="button"
            className={!isDeveloper ? "active" : ""}
            onClick={() => setSelectedMode("player")}
            aria-pressed={!isDeveloper}
            disabled={isSubmitting}
          >
            PLAYER
          </button>

          <button
            type="button"
            className={isDeveloper ? "active" : ""}
            onClick={() => setSelectedMode("developer")}
            aria-pressed={isDeveloper}
            disabled={isSubmitting}
          >
            DEVELOPER
          </button>
        </div>

        <form className="signin-form" onSubmit={handleSubmit}>
          {isDeveloper && (
            <>
              <div className="signin-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="4" y="3" width="16" height="18" rx="1.5" />
                  <path d="M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-4h4v4" />
                </svg>

                <input
                  type="text"
                  placeholder="Organization name"
                  aria-label="Organization name"
                  value={organizationName}
                  onChange={(event) => {
                    setOrganizationName(event.target.value);
                    setError("");
                  }}
                  minLength={2}
                  maxLength={255}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="signin-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>

                <input
                  type="email"
                  placeholder="Organization email"
                  aria-label="Organization email"
                  value={organizationEmail}
                  onChange={(event) => {
                    setOrganizationEmail(event.target.value);
                    setError("");
                  }}
                  maxLength={255}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <p className="signin-hint">
                Your organization membership will be reviewed by a GameScope
                administrator.
              </p>
            </>
          )}

          <div className="signin-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>

            <input
              type="text"
              placeholder="Username"
              aria-label="Username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setError("");
              }}
              autoComplete="username"
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]+"
              title="Use only letters, numbers, and underscores."
              required
              disabled={isSubmitting}
            />
          </div>

          <p className="signin-hint">
            3–30 characters. Letters, numbers, and underscores only.
          </p>

          <div className="signin-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>

            <input
              type="email"
              placeholder="Email"
              aria-label="Email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              autoComplete="email"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="signin-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>

            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password (at least 8 characters)"
              aria-label="Password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              autoComplete="new-password"
              minLength={8}
              required
              disabled={isSubmitting}
            />

            <button
              type="button"
              className="signin-show"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              disabled={isSubmitting}
            >
              {showPassword ? "HIDE" : "SHOW"}
            </button>
          </div>

          {password && (
            <div
              className={`signin-strength strength-${passwordStrength}`}
            >
              <span className="signin-strength-bars" aria-hidden="true">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className={level <= passwordStrength ? "on" : ""}
                  />
                ))}
              </span>

              <span>
                Password strength:{" "}
                <strong>{STRENGTH_LABELS[passwordStrength]}</strong>
              </span>
            </div>
          )}

          <div className="signin-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>

            <input
              type={showConfirmPassword ? "text" : "password"}
              placeholder="Confirm password"
              aria-label="Confirm password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setError("");
              }}
              autoComplete="new-password"
              required
              disabled={isSubmitting}
            />

            <button
              type="button"
              className="signin-show"
              onClick={() =>
                setShowConfirmPassword((current) => !current)
              }
              aria-label={
                showConfirmPassword ? "Hide password" : "Show password"
              }
              disabled={isSubmitting}
            >
              {showConfirmPassword ? "HIDE" : "SHOW"}
            </button>
          </div>

          {confirmPassword && (
            <p
              className={`signin-match ${
                password === confirmPassword ? "matched" : "not-matched"
              }`}
            >
              {password === confirmPassword
                ? "✓ Passwords match"
                : "✕ Passwords do not match"}
            </p>
          )}

          <label className="signin-terms">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(event) => {
                setAcceptedTerms(event.target.checked);
                setError("");
              }}
              disabled={isSubmitting}
            />

            <span>I agree to the GameScope terms and conditions.</span>
          </label>

          {error && (
            <p className="signin-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="signin-submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
          </button>
        </form>

        <p className="signin-signup">
          Already have an account?{" "}
          <button type="button" onClick={onBack} disabled={isSubmitting}>
            Sign In
          </button>
        </p>

        <p className="signin-fineprint">
          {isDeveloper
            ? "Your developer access will be available after organization verification and admin approval."
            : "Your gaming journey starts here."}
        </p>
      </section>
    </main>
  );
}

export default SignUp;

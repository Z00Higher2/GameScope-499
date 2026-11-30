
import React, { useState } from "react";
import type { Mode } from "../type";
import { resetPassword } from "../api";
import logo from "../img/gamescope-logo-light.png";
import PongLogo from "./PongLogo";
import "./SignIn.css";

interface ResetPasswordProps {
  darkMode: boolean;
  mode: Mode;
  token: string;
  onBack: () => void;
}

function ResetPassword({
  mode,
  token,
  onBack,
}: ResetPasswordProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (loading) return;

    setError("");

    if (!token) {
      setError(
        "Your password-reset link is invalid or missing its token."
      );
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setError("Your password must be between 8 and 128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await resetPassword({
        token,
        new_password: password,
      });

      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reset your password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      className={`signin-page ${
        mode === "developer" ? "signin-dev" : "signin-player"
      }`}
    >
      <section className="signin-card" aria-labelledby="reset-title">
        <button
          type="button"
          className="signin-back"
          onClick={onBack}
          disabled={loading}
        >
          ← Back to Sign In
        </button>

        <PongLogo src={logo} />

        <h1 id="reset-title">
          {submitted ? "PASSWORD UPDATED" : "RESET PASSWORD"}
        </h1>

        <p className="signin-subtitle">
          {submitted
            ? "Your account password has been updated."
            : "Create a new password for your GameScope account."}
        </p>

        {!submitted ? (
          <form className="signin-form" onSubmit={handleSubmit}>
            <div className="signin-field">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>

              <input
                type="password"
                placeholder="New password"
                aria-label="New password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                disabled={loading}
              />
            </div>

            <p className="signin-hint">Use between 8 and 128 characters.</p>

            <div className="signin-field">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>

              <input
                type="password"
                placeholder="Confirm new password"
                aria-label="Confirm new password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError("");
                }}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                disabled={loading}
              />
            </div>

            {error && (
              <p className="signin-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="signin-submit"
              disabled={loading}
            >
              {loading ? "UPDATING PASSWORD..." : "UPDATE PASSWORD"}
            </button>
          </form>
        ) : (
          <div className="signin-form" role="status">
            <p className="signin-success">
              Your password has been changed successfully. You can now sign
              in using your new password.
            </p>

            <button
              type="button"
              className="signin-submit"
              onClick={onBack}
            >
              RETURN TO SIGN IN
            </button>
          </div>
        )}

        <p className="signin-fineprint">GameScope account security.</p>
      </section>
    </main>
  );
}

export default ResetPassword;

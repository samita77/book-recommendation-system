"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [username, setUsername] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [resetToken, setResetToken] = useState("");

  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResetToken("");

    if (!username) {
      setError("Please enter your username.");
      return;
    }

    try {
      const response = await fetch("http://localhost:3005/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.message || "Request failed. Please try again.");
        return;
      }

      if (data.resetToken) {
        setResetToken(data.resetToken);
      }

      setIsSubmitted(true);
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bgPrimary px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 rounded-lg bg-surface p-8 shadow-md">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-bgPrimary">Reset Password</h2>
          <p className="mt-2 text-sm text-bgPrimary/80">
            Enter your username to receive reset instructions
          </p>
        </div>

        {isSubmitted ? (
          <div className="mt-4 rounded-md bg-green-50 p-4 text-center">
            <h3 className="text-sm font-medium text-green-800">Check your email</h3>
            <div className="mt-2 text-sm text-green-700">
              <p>If the account exists, a reset token was created.</p>
            </div>
            {resetToken && (
              <div className="mt-3 text-xs text-green-700 break-all">
                Reset token (dev only): <strong>{resetToken}</strong>
                <div className="mt-2">
                  <Link
                    href={`/reset-password?token=${encodeURIComponent(resetToken)}`}
                    className="text-sm font-medium text-accent hover:text-accent/80"
                  >
                    Open reset form
                  </Link>
                </div>
              </div>
            )}
            <div className="mt-4">
              <Link href="/login" className="text-sm font-medium text-accent hover:text-accent/80">
                Back to Login
              </Link>
            </div>
          </div>
        ) : (
          <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
            {error && (
                <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
                  {error}
                </div>
            )}
            <div>
              <label htmlFor="username" className="sr-only">Username</label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                className="relative block w-full rounded-md border-0 py-1.5 px-3 bg-bgPrimary text-primaryText ring-1 ring-inset ring-primaryText/30 placeholder:text-primaryText/50 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-accent sm:text-sm sm:leading-6"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            <div>
              <button
                type="submit"
                className="group relative flex w-full justify-center rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Send Reset Link
              </button>
            </div>
            
            <div className="text-center">
                <Link href="/login" className="text-sm font-medium text-bgPrimary hover:text-accent">
                    Back to Login
                </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

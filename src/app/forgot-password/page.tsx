"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);

  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
        setError("Please enter a valid email address.");
        return;
    }

    // Mock functionality
    setIsSubmitted(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bgPrimary px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 rounded-lg bg-surface p-8 shadow-md">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-bgPrimary">Reset Password</h2>
          <p className="mt-2 text-sm text-bgPrimary/80">
            Enter your email to receive reset instructions
          </p>
        </div>

        {isSubmitted ? (
          <div className="mt-4 rounded-md bg-green-50 p-4 text-center">
            <h3 className="text-sm font-medium text-green-800">Check your email</h3>
            <div className="mt-2 text-sm text-green-700">
              <p>Reset link sent to <strong>{email}</strong></p>
            </div>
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
              <label htmlFor="email-address" className="sr-only">Email address</label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="relative block w-full rounded-md border-0 py-1.5 px-3 bg-bgPrimary text-primaryText ring-1 ring-inset ring-primaryText/30 placeholder:text-primaryText/50 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-accent sm:text-sm sm:leading-6"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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

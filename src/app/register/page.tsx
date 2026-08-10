"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const STORAGE_KEY_USERS = "registered_users";
  const [usernameExists, setUsernameExists] = useState(false);
  const [emailExists, setEmailExists] = useState(false);
  
  const { register } = useAuth();
  const router = useRouter();

  // Password strength logic
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: "", color: "bg-surface", issues: [] };

    const issues = [];
    if (pass.length < 8) issues.push("at least 8 characters");
    if (!/[a-z]/.test(pass)) issues.push("a lowercase letter");
    if (!/[A-Z]/.test(pass)) issues.push("an uppercase letter");
    if (!/[0-9]/.test(pass)) issues.push("a number");
    if (!/[!@#$%^&*()\-+]/.test(pass)) issues.push("a special character (!@#$%^&*()-+)");

    const passedCount = 5 - issues.length;

    let strengthLabel = "Weak";
    let color = "bg-red-500";
    
    if (passedCount >= 3) {
        strengthLabel = "Fair";
        color = "bg-yellow-500";
    }
    if (passedCount >= 4) {
        strengthLabel = "Good";
        color = "bg-blue-500";
    }
    if (passedCount === 5) {
        strengthLabel = "Strong";
        color = "bg-green-500";
    }

    return { score: passedCount, label: strengthLabel, color, issues };
  };

  const strength = getPasswordStrength(password);

  const getRegisteredUsers = () => {
    if (typeof window === "undefined") return [] as { username: string; email: string }[];
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USERS);
      return saved ? (JSON.parse(saved) as { username: string; email: string }[]) : [];
    } catch {
      return [] as { username: string; email: string }[];
    }
  };

  useEffect(() => {
    const users = getRegisteredUsers();
    const normalizedName = name.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();

    setUsernameExists(
      normalizedName.length > 0 &&
        users.some(user => user.username.toLowerCase() === normalizedName)
    );
    setEmailExists(
      normalizedEmail.length > 0 &&
        users.some(user => user.email.toLowerCase() === normalizedEmail)
    );
  }, [name, email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    if (!name || !email || !password || !confirmPassword) {
      setError("Please fill in all fields.");
      setIsSubmitting(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setIsSubmitting(false);
      return;
    }

    // Email validation
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
        setError("Please enter a valid email address.");
        setIsSubmitting(false);
        return;
    }

    // Username validation (Only alphabets)
    if (!/^[a-zA-Z]+$/.test(name)) {
        setError("Username must contain only alphabets.");
        setIsSubmitting(false);
        return;
    }

    if (strength.issues.length > 0) {
        setError(`Password is too weak. Please fix the issues below.`);
        setIsSubmitting(false);
        return;
    }

    const registeredUsers = getRegisteredUsers();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim().toLowerCase();

    const hasDuplicate = registeredUsers.some(user => {
      return user.email.toLowerCase() === normalizedEmail || user.username.toLowerCase() === normalizedName;
    });

    if (hasDuplicate) {
      setError("Username or email already exists.");
      setIsSubmitting(false);
      return;
    }

    try {
      // DIRECT FETCH CALL TO BACKEND
      const response = await fetch("http://localhost:3005/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        // MAPPING FRONTEND 'name' TO BACKEND 'username'
        body: JSON.stringify({
          username: name,
          email: email,
          password: password,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Success!
        alert("Registration Successful! Please log in.");
        if (typeof window !== "undefined") {
          const updated = [...registeredUsers, { username: name.trim(), email: normalizedEmail }];
          localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(updated));
        }
        router.push("/login"); 
      } else {
        const message = String(data.message || "Registration failed");
        const lowerMessage = message.toLowerCase();
        if (lowerMessage.includes("username")) {
          setUsernameExists(true);
        }
        if (lowerMessage.includes("email")) {
          setEmailExists(true);
        }
        setError(message);
      }
    } catch (err) {
      console.error(err);
      setError("Could not connect to the backend server. Is it running on port 3005?");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bgPrimary px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 rounded-lg bg-surface p-8 shadow-md">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-bgPrimary">Create Account</h2>
          <p className="mt-2 text-sm text-bgPrimary/80">
            Or{" "}
            <Link href="/login" className="font-medium text-accent hover:text-accent/80 hover:underline">
              sign in to your existing account
            </Link>
          </p>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}
          <div className="-space-y-px rounded-md shadow-sm">
            <div className="mb-4">
              <label htmlFor="name" className="sr-only">Username</label>
              <input
                id="name"
                name="name"
                type="text"
                required
                className="relative block w-full rounded-md border-0 py-1.5 px-3 bg-bgPrimary text-primaryText ring-1 ring-inset ring-primaryText/30 placeholder:text-primaryText/50 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-accent sm:text-sm sm:leading-6"
                placeholder="Username"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {usernameExists && (
                <p className="mt-1 text-xs text-red-500">Username already exists.</p>
              )}
            </div>
            <div className="mb-4">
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
              {emailExists && (
                <p className="mt-1 text-xs text-red-500">Email already exists.</p>
              )}
            </div>
            <div className="relative mb-4">
              <label htmlFor="password" className="sr-only">Password</label>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                className="relative block w-full rounded-md border-0 py-1.5 px-3 bg-bgPrimary text-primaryText ring-1 ring-inset ring-primaryText/30 placeholder:text-primaryText/50 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-accent sm:text-sm sm:leading-6"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-primaryText/60 hover:text-primaryText"
                onClick={() => setShowPassword(!showPassword)}
              >
                {/* Simple Eye Icon SVG */}
                {showPassword ? (
                   <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                   <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                 </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  </svg>
                )}
              </button>
            </div>

            <div className="relative mb-4">
              <label htmlFor="confirm-password" className="sr-only">Confirm Password</label>
              <input
                id="confirm-password"
                name="confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                className="relative block w-full rounded-md border-0 py-1.5 px-3 bg-bgPrimary text-primaryText ring-1 ring-inset ring-primaryText/30 placeholder:text-primaryText/50 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-accent sm:text-sm sm:leading-6"
                placeholder="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-primaryText/60 hover:text-primaryText"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                  </svg>
                )}
              </button>
            </div>
            
            {/* Password Strength Meter */}
            {password && (
                <div className="mb-4">
                    <div className="flex justify-between mb-1">
                        <span className="text-xs font-medium text-bgPrimary">Strength: {strength.label}</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div 
                            className={`h-1.5 rounded-full transition-all duration-300 ${strength.color}`} 
                            style={{ width: `${(strength.score / 5) * 100}%` }}
                        ></div>
                    </div>
                    {strength.issues.length > 0 && (
                        <div className="mt-2 text-left">
                             <p className="text-xs text-red-400 font-medium">Missing requirements:</p>
                             <ul className="list-disc list-inside text-xs text-red-300 mt-1">
                                {strength.issues.map((issue, index) => (
                                    <li key={index}>{issue}</li>
                                ))}
                             </ul>
                        </div>
                    )}
                </div>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="group relative flex w-full justify-center rounded-md bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-70"
            >
              {isSubmitting ? "Creating Account..." : "Register"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

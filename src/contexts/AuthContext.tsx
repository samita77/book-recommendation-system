"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchPreferences } from "@/lib/api";
import { UserPreferenceTracker } from "@/lib/algorithms";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3005";

export interface User {
  id: string | number;
  username: string; // The main identifier from backend
  name?: string; // Optional display name if supported later
  email?: string; // Optional as not in current backend schema
  role?: 'user' | 'admin'; // Optional
  image?: string;
  joinedDate?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, pass: string) => Promise<{ success: boolean; message?: string }>;
  register: (name: string, email: string, pass: string) => Promise<{ success: boolean; message?: string }>;
  updateProfile: (data: Partial<User>) => Promise<{ success: boolean; message?: string }>;
  changePassword: (currentPass: string, newPass: string) => Promise<{ success: boolean; message?: string }>;
  uploadImage: (file: File) => Promise<{ success: boolean; url?: string; message?: string }>;
  deleteAccount: () => Promise<void>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalizeUser(rawUser: unknown, fallbackUsername?: string): User | null {
  if (!rawUser || typeof rawUser !== "object") {
    if (fallbackUsername) {
      return { id: fallbackUsername, username: fallbackUsername };
    }
    return null;
  }

  const u = rawUser as any;

  const usernameCandidate: unknown =
    u.username ?? u.name ?? u.email ?? fallbackUsername;
  const username =
    typeof usernameCandidate === "string" && usernameCandidate.trim()
      ? usernameCandidate
      : undefined;

  let id: unknown = u.id;
  if (id === undefined || id === null) id = u._id;
  if (id === undefined || id === null) id = u.userId;
  if (id === undefined || id === null) id = username;

  if (id === undefined || id === null) return null;

  const normalizedUsername = username ?? (typeof id === "string" ? id : "User");
  return { ...u, id, username: normalizedUsername } as User;
}

async function syncPreferencesToLocal(userId: string | number) {
  try {
    const prefs = await fetchPreferences();
    if (prefs) {
      if (prefs.shelves) localStorage.setItem(`bookShelves_${userId}`, JSON.stringify(prefs.shelves));
      if (prefs.followedAuthors) localStorage.setItem(`followedAuthors_${userId}`, JSON.stringify(prefs.followedAuthors));
      if (prefs.interactions) localStorage.setItem(`user_interactions_${userId}`, JSON.stringify(prefs.interactions));
    }
  } catch(e) { console.error(e); }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Check for existing session on mount
    const storedUser = localStorage.getItem("currentUser");
    const token = localStorage.getItem("token");

    if (storedUser && token) {
      try {
        const parsedUser = JSON.parse(storedUser);
        const normalized = normalizeUser(parsedUser);

        if (normalized) {
          setUser(normalized);
        } else {
          localStorage.removeItem("currentUser");
          localStorage.removeItem("token");
        }
      } catch (e) {
        localStorage.removeItem("currentUser");
      }
    }

    // Always fetch fresh profile from backend if we have a token
    const freshToken = localStorage.getItem("token");
    if (freshToken) {
      (async () => {
        try {
          const response = await fetch(`${API_URL}/auth/profile`, {
            headers: { "Authorization": `Bearer ${freshToken}` }
          });

          if (response.status === 401 || response.status === 403) {
            localStorage.removeItem("currentUser");
            localStorage.removeItem("token");
            setUser(null);
            return;
          }

          if (!response.ok) {
            console.warn("Profile fetch failed with status", response.status);
            return;
          }

          const data = await response.json();
          const normalized = normalizeUser(data);
          if (normalized) {
            setUser(normalized);
            syncPreferencesToLocal(normalized.id);
            try {
              localStorage.setItem("currentUser", JSON.stringify(normalized));
            } catch (e) {
              console.error("Failed to update localStorage with fresh profile", e);
            }
          }
        } catch (err) {
          console.warn("Profile fetch error", err);
        } finally {
          setLoading(false);
        }
      })();
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (username: string, pass: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password: pass }),
      });

      const data = await response.json();

      if (response.ok) {
        const normalized = normalizeUser(data.user ?? data, username);
        if (!normalized) {
          return { success: false, message: "Login response missing user identity." };
        }

        setUser(normalized);
        localStorage.setItem("currentUser", JSON.stringify(normalized));
        if (data?.token) localStorage.setItem("token", data.token);
        await syncPreferencesToLocal(normalized.id);
        
        // Merge guest data after sync
        const tracker = new UserPreferenceTracker(normalized.id);
        tracker.mergeGuestData(normalized.id);
        
        return { success: true };
      } else {
        return { success: false, message: data.message || "Login failed." };
      }
    } catch (error) {
      console.error("Login Error:", error);
      return { success: false, message: "Could not connect to the backend server." };
    }
  };

  const register = async (name: string, email: string, pass: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: name,
          password: pass,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // If backend returns user/token, store a normalized session.
        const normalized = normalizeUser(data.user ?? data, name);
        if (normalized) {
          setUser(normalized);
          localStorage.setItem("currentUser", JSON.stringify(normalized));
          if (data?.token) localStorage.setItem("token", data.token);
          
          // Merge guest data for newly registered users
          const tracker = new UserPreferenceTracker(normalized.id);
          tracker.mergeGuestData(normalized.id);
        }
        return { success: true };
      } else {
        return { success: false, message: data.message || "Registration failed." };
      }
    } catch (error) {
      console.error("Registration Error:", error);
      return { success: false, message: "Could not connect to the backend server." };
    }
  };

  const updateProfile = async (data: Partial<User>) => {
    if (!user) return { success: false, message: "Not authenticated" };

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_URL}/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify(data)
      });

      const resData = await response.json();

      if (response.ok) {
        setUser((prevUser) => {
          if (!prevUser) return null;
          const updatedUser = { ...prevUser, ...data };
          try {
            localStorage.setItem("currentUser", JSON.stringify(updatedUser));
          } catch (err) {
            console.error("Failed to save to localStorage", err);
          }
          return updatedUser;
        });
        return { success: true };
      } else {
        return { success: false, message: resData.message || "Update failed" };
      }
    } catch (error) {
      console.error("Profile Update Error:", error);
      return { success: false, message: "Connection failed" };
    }
  };

  const changePassword = async (currentPass: string, newPass: string) => {
    if (!user) return { success: false, message: "Not authenticated" };

    try {
      const token = localStorage.getItem("token");
      const response = await fetch("http://localhost:3005/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ currentPassword: currentPass, newPassword: newPass })
      });

      const resData = await response.json();
      if (response.ok) {
        return { success: true };
      } else {
        return { success: false, message: resData.message || "Password change failed" };
      }
    } catch (e) {
      return { success: false, message: "Connection failed" };
    }
  };

  const uploadImage = async (file: File) => {
    // Convert to Base64 and update profile
    return new Promise<{ success: boolean; url?: string; message?: string }>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        try {
          const token = localStorage.getItem("token");
          const response = await fetch("http://localhost:3005/auth/profile", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { "Authorization": `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ image: base64 })
          });

          const resData = await response.json();
          if (response.ok) {
            // Update user state with new image using functional update to ensure we have latest user state
            setUser((prevUser) => {
              if (!prevUser) return null;
              const updatedUser = { ...prevUser, image: base64 };
              try {
                localStorage.setItem("currentUser", JSON.stringify(updatedUser));
              } catch (err) {
                console.error("Failed to save to localStorage", err);
              }
              return updatedUser;
            });
            resolve({ success: true, url: base64 });
          } else {
            resolve({ success: false, message: resData.message || "Upload failed" });
          }
        } catch (error) {
          console.error("Image upload error:", error);
          resolve({ success: false, message: "Upload failed" });
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const deleteAccount = async () => {
    if (!user) return;
    try {
      const token = localStorage.getItem("token");
      await fetch("http://localhost:3005/auth/account", {
        method: "DELETE",
        headers: token ? { "Authorization": `Bearer ${token}` } : undefined
      });
    } catch (e) {
      console.error("Delete account error", e);
    } finally {
      logout();
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("currentUser");
    localStorage.removeItem("token");
    router.replace("/login");
  };

  return (
    <AuthContext.Provider value={{ user, login, register, updateProfile, changePassword, uploadImage, deleteAccount, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

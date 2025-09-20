// pages/Login.tsx
import React, { useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getToken, parseError } from "../services/loginService";
import { toast } from "react-hot-toast";

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const qs = useMemo(
    () => new URLSearchParams(location.search),
    [location.search]
  );
  const redirectTo = qs.get("redirect") || "/";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [clientUsername, setClientUsername] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    const state = await getToken(
      username.trim(),
      password,
      clientUsername.trim() || undefined
    );
    setLoading(false);

    if (state) {
      toast.success("Logged in");
      navigate(redirectTo, { replace: true });
    } else {
      toast.error("Invalid credentials or login failed");
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-100">
      <form
        onSubmit={onSubmit}
        className="bg-white border rounded-lg shadow p-6 w-screen max-w-sm"
        style={{ fontFamily: "'PT Sans', sans-serif" }}
      >
        <h1 className="text-xl font-semibold text-gray-800 text-center mb-4">
          Sign in
        </h1>

        <label className="block text-sm text-gray-700 mb-1">Username</label>
        <input
          className="w-full border rounded px-3 py-2 mb-3 outline-none focus:ring"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoFocus
          required
        />

        <label className="block text-sm text-gray-700 mb-1">Password</label>
        <input
          type="password"
          className="w-full border rounded px-3 py-2 mb-3 outline-none focus:ring"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <label className="block text-sm text-gray-700 mb-1">
          Client Username <span className="text-gray-400">(optional)</span>
        </label>
        <input
          className="w-full border rounded px-3 py-2 mb-4 outline-none focus:ring"
          value={clientUsername}
          onChange={(e) => setClientUsername(e.target.value)}
          placeholder='e.g. "SAMSUNG"'
        />

        <button
          type="submit"
          disabled={loading}
          className={`w-full py-2 rounded text-white ${
            loading ? "bg-indigo-300" : "bg-indigo-500 hover:bg-indigo-600"
          }`}
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
};

export default Login;

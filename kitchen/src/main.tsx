import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Leaf, ArrowRight, RefreshCw } from "lucide-react";
import HomeWorkspace from "../../src/HomeWorkspace";
import "../../src/styles.css";
import "../../src/calendar.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import type { HouseholdUser } from "../lib/household";
import "../app/globals.css";
import "./self-hosted.css";
import "../../src/home.css";
const PROFILE = "jk-home-household-profile";
// Read existing offline profiles after the rename.
if (!localStorage.getItem(PROFILE)) { const old = localStorage.getItem("home-planner-household-profile") || localStorage.getItem("neateat-household-profile"); if (old) localStorage.setItem(PROFILE, old); }
function App() {
  const [user, setUser] = useState<HouseholdUser | null>(null), [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState(false), [error, setError] = useState("");
  const signedIn = (value: HouseholdUser) => { localStorage.setItem(PROFILE, JSON.stringify(value)); setUser(value); setLoading(false); setError(""); };
  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/session", {cache: "no-store", signal: AbortSignal.timeout(10_000)}), result = await response.json();
      if (response.ok) signedIn(result.user);
      else if (response.status === 401) { setUser(null); setSetup(!!result.needsSetup); }
      else throw new Error(result.error || "The kitchen could not be reached.");
    } catch {
      try { const saved = JSON.parse(localStorage.getItem(PROFILE) || "null"); if (saved?.id && saved?.name && saved?.accountId) setUser(saved); else setError("Connect to your server to open J&K Home for the first time."); }
      catch { setError("Connect to your server and try again."); }
    } finally { setLoading(false); }
  };
  useEffect(() => {
    void load();
    const expired = () => { setUser(null); setSetup(false); setError("Your session expired. Sign in again to sync saved changes."); };
    window.addEventListener("jk-home:auth-required", expired);
    return () => window.removeEventListener("jk-home:auth-required", expired);
  }, []);
  const signOut = async () => {
    try {
      const response = await fetch("/api/logout", {method: "POST"});
      if (!response.ok) throw new Error("Sign out failed.");
      if (user) localStorage.removeItem(`jk-home-household-v1:${user.id}`);
      localStorage.removeItem(PROFILE); localStorage.removeItem("home-planner-household-profile"); if (user) localStorage.removeItem(`home-planner-household-v1:${user.id}`); localStorage.removeItem("neateat-household-profile"); if (user) localStorage.removeItem(`neateat-household-v1:${user.id}`); setUser(null); location.hash = "";
    } catch { alert("Connect to J&K Home before signing out."); }
  };
  if (loading) return <div className="kitchen-workspace"><div className="auth-page"><div className="auth-card"><Leaf size={32}/><h1>Loading…</h1></div></div></div>;
  if (user) return <HomeWorkspace key={user.accountId} user={user} onSignOut={() => void signOut()}/>;
  return <div className="kitchen-workspace"><div className="auth-page"><main className="auth-card">
    <span className="brand-mark"><Leaf size={28}/></span><span className="eyebrow">J&K Home</span>
    <h1>{setup ? "Create owner account" : "Sign in"}</h1>
    <p>{setup ? "Use the setup code from the container log and choose a unique password." : "Sign in to your calendar, meals, tasks and shopping list."}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <Login setup={setup} onUser={signedIn}/>
    <button type="button" className="text-button" onClick={() => void load()}><RefreshCw size={14}/>Check connection</button>
    <p className="field-help">Each household member has a separate login and shares the same recipes and meal plans.</p>
  </main></div></div>;
}
function Login({setup, onUser}: {setup: boolean; onUser: (user: HouseholdUser) => void}) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(setup ? "/api/setup" : "/api/login", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)}), result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign in.");
      onUser(result.user);
    } catch (e) { setError(e instanceof Error ? e.message : "Connect to your server and try again."); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="auth-form">
    {setup && <><label className="field"><span>Setup code from the container log</span><input name="code" required autoComplete="off" maxLength={100}/></label><label className="field"><span>Your name</span><input name="name" required autoComplete="name" maxLength={80}/></label></>}
    <label className="field"><span>Username</span><input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={40}/></label>
    <label className="field"><span>Password{setup ? " (at least 12 characters)" : ""}</span><input name="password" type="password" required autoComplete={setup ? "new-password" : "current-password"} minLength={setup ? 12 : 1} maxLength={200}/></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button primary" type="submit" disabled={busy}>{busy ? <RefreshCw className="spin" size={17}/> : <ArrowRight size={17}/>} {busy ? "Opening…" : setup ? "Create account" : "Sign in"}</button>
  </form>;
}
createRoot(document.getElementById("root")!).render(<App/>);

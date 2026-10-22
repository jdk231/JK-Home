import { useEffect, useState, type FormEvent } from "react";
import { Users, LockKeyhole, RefreshCw, CheckCircle2 } from "lucide-react";
import type { HouseholdUser } from "../lib/household";
async function post(url: string, body: unknown) {
  const response = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}), result = await response.json();
  if (!response.ok) throw new Error(result.error || "The update could not be saved.");
  return result;
}
type Model = {name: string; details?: {parameter_size?: string; quantization_level?: string}};
export function LocalAISettings({admin}: {admin: boolean}) {
  const [models, setModels] = useState<Model[]>([]), [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("Checking Ollama…"), [connected, setConnected] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/ai/config", {cache: "no-store"}), result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setModels(result.models); setSelected(result.model); setConnected(result.connected);
      setMessage(result.connected ? "Connected to your local Ollama server." : result.message);
    } catch { setMessage("Could not check Ollama. Connect to your kitchen and try again."); setConnected(false); }
    finally { setBusy(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const save = async () => {
    setBusy(true);
    try { await post("/api/ai/config", {model: selected}); setMessage("Vision model saved for everyone in your kitchen."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not save this model."); }
    finally { setBusy(false); }
  };
  return <>
    <p>Your Unraid server reads fridge photos and recipe screenshots using Ollama. No cloud API key is needed.</p>
    <p className="field-help" role="status">{message}</p>
    <label className="field"><span>Photo model</span><select aria-label="Ollama photo model" value={selected} onChange={e => setSelected(e.target.value)} disabled={!admin || busy || !connected}>
      {!models.some(m => m.name === selected) && <option value={selected}>{selected || "Choose a model"}</option>}
      {models.map(m => <option key={m.name} value={m.name}>{m.name}{m.details?.quantization_level ? ` · ${m.details.quantization_level}` : ""}</option>)}
    </select></label>
    <div className="button-group">{admin && <button className="button secondary" disabled={busy || !connected || !selected} onClick={() => void save()}><CheckCircle2 size={15}/>Save photo model</button>}<button className="text-button" disabled={busy} onClick={() => void refresh()}><RefreshCw size={14} className={busy ? "spin" : ""}/>Refresh models</button></div>
    <p className="field-help">Choose a model that supports images. Photos go to the configured Ollama server only when you request a scan. Review recognition and quantities before saving. Keep Ollama configured to use local models.</p>
  </>;
}
export function HouseholdSettings({user}: {user: HouseholdUser}) {
  const [accounts, setAccounts] = useState<{id: string; name: string; username: string; role: string}[]>([]);
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/accounts").then(r => r.json()).then(r => setAccounts(r.accounts || [])).catch(() => {}); }, []);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget; setBusy(true); setMessage("");
    try { const result = await post("/api/accounts", Object.fromEntries(new FormData(form))); setAccounts(result.accounts); form.reset(); setMessage("Household account added. They can now sign in on their own device."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not add the account."); }
    finally { setBusy(false); }
  };
  return <section className="settings-panel"><h2><Users size={19}/>Household accounts</h2>
    <p>Everyone listed here shares this kitchen’s recipes, plans, pantry and shopping lists.</p>
    <div className="household-members">{accounts.map(a => <div key={a.id}><strong>{a.name}</strong><span>{a.username} · {a.role === "admin" ? "Owner" : "Member"}</span></div>)}</div>
    {user.role === "admin" && <form onSubmit={add}><h3 className="settings-subtitle">Add a household member</h3><div className="form-grid">
      <label className="field"><span>Name</span><input name="name" required maxLength={80} autoComplete="off"/></label>
      <label className="field"><span>Username</span><input name="username" required minLength={3} maxLength={40} autoCapitalize="none" autoComplete="off"/></label>
      <label className="field"><span>Password (12+ characters)</span><input name="password" required type="password" minLength={12} maxLength={200} autoComplete="new-password"/></label>
    </div><button className="button secondary" type="submit" disabled={busy}>{busy ? "Saving…" : "Add member"}</button></form>}
    {message && <p className="field-help" role="status">{message}</p>}
  </section>;
}
export function PasswordSettings() {
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, input = Object.fromEntries(new FormData(form)); setMessage("");
    if (input.password !== input.confirm) { setMessage("The new passwords do not match."); return; }
    setBusy(true);
    try { await post("/api/password", input); form.reset(); setMessage("Password changed. Your other devices will need to sign in again."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not change the password."); }
    finally { setBusy(false); }
  };
  return <section className="settings-panel"><h2><LockKeyhole size={19}/>Your password</h2><form onSubmit={submit}>
    <label className="field"><span>Current password</span><input name="current" type="password" required maxLength={200} autoComplete="current-password"/></label>
    <label className="field"><span>New password (12+ characters)</span><input name="password" type="password" required minLength={12} maxLength={200} autoComplete="new-password"/></label>
    <label className="field"><span>Confirm new password</span><input name="confirm" type="password" required minLength={12} maxLength={200} autoComplete="new-password"/></label>
    <button className="button secondary" disabled={busy} type="submit">{busy ? "Saving…" : "Change password"}</button>
  </form>{message && <p className="field-help" role="status">{message}</p>}</section>;
}

import { newId } from "./id";
"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { Cell, Cells, mergeCells, newer } from "./model";
import { cellValueSchema } from "./validation";
export function useKitchen(userId: string) {
  const [cells, setCells] = useState<Cells>({}); const current = useRef<Cells>({});
  const pending = useRef<Cells>({}); const actor = useRef(""); const clock = useRef(0);
  const [ready,setReady] = useState(false); const [status,setStatus] = useState("Connecting…");
  const busy = useRef(false); const retry = useRef<() => Promise<void>>(async () => {});
  const storageKey = `jk-home-household-v1:${userId}`;
  const persist = useCallback(() => {
    try { localStorage.setItem(storageKey, JSON.stringify({ cells: current.current, pending: pending.current })); }
    catch { setStatus("Device storage full — keep this tab open to sync"); }
    setCells({ ...current.current });
  },[storageKey]);
  useEffect(() => {
    actor.current = localStorage.getItem("jk-home-device") || newId(); localStorage.setItem("jk-home-device",actor.current);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || localStorage.getItem(`home-planner-household-v1:${userId}`) || localStorage.getItem(`neateat-household-v1:${userId}`) || "{}");
      const valid = (input: Cells = {}) => Object.fromEntries(Object.entries(input).filter(([key, c]) => c && Number.isSafeInteger(c.stamp) && c.stamp >= 0 && typeof c.actor === "string" && cellValueSchema(key).safeParse(c.value).success));
      current.current = valid(saved.cells); pending.current = valid(saved.pending);
      clock.current = Math.max(0,...Object.values(current.current).map(c=>c.stamp));
    } catch { current.current = {}; pending.current = {}; }
    setCells({ ...current.current }); setReady(true);
    let alive = true;
    const sync = async () => {
      if (busy.current || !alive) return;
      if (!navigator.onLine) { setStatus("Offline · saved on this device"); return; }
      busy.current = true;
      try {
        setStatus("Syncing…");
        // Bounded batches avoid large requests when restoring a backup.
        const entries = Object.entries(pending.current); const chunks: Cells[] = [];
        for (let i=0;i<entries.length;i+=50) chunks.push(Object.fromEntries(entries.slice(i,i+50)));
        if (!chunks.length) chunks.push({});
        for (const snapshot of chunks) {
          const hasWrites = Object.keys(snapshot).length > 0;
          const response = await fetch("/api/sync", { method: hasWrites ? "POST" : "GET", headers: hasWrites ? {"Content-Type":"application/json"} : undefined, body: hasWrites ? JSON.stringify(snapshot) : undefined, cache:"no-store", signal: AbortSignal.timeout(15000) });
          if (!response.ok) {if(response.status===401)window.dispatchEvent(new Event("jk-home:auth-required")); throw new Error(response.status===401 ? "Sign in again to sync" : "Sync paused · tap to retry");}
          const remote = (await response.json() as {cells: Cells}).cells;
          if (!alive) return;
          current.current = mergeCells(current.current,remote);
          clock.current = Math.max(clock.current,...Object.values(remote).map(c=>c.stamp));
          for (const [key,sent] of Object.entries(snapshot)) if (pending.current[key]?.stamp === sent.stamp && pending.current[key]?.actor === sent.actor) delete pending.current[key];
          persist();
        }
        setStatus(Object.keys(pending.current).length ? "Changes saved · waiting to sync" : "All changes synced");
      } catch (error) { if (alive) setStatus(error instanceof Error && error.message.includes("Sign in") ? error.message : "Sync paused · saved on this device"); }
      finally { busy.current = false; }
    };
    retry.current=sync; void sync();
    const interval = setInterval(()=>{if(document.visibilityState==="visible") void sync();},15000);
    const onVisibility=()=>{if(document.visibilityState==="visible") void sync();};
    const onStorage=(e:StorageEvent)=>{if(e.key!==storageKey || !e.newValue)return;try{const other=JSON.parse(e.newValue); current.current=mergeCells(current.current,other.cells||{}); for(const [key,c] of Object.entries(other.pending||{}) as [string,Cell][]) if(newer(c,pending.current[key]))pending.current[key]=c; setCells({...current.current});}catch{}};
    window.addEventListener("online",sync); document.addEventListener("visibilitychange",onVisibility); window.addEventListener("storage",onStorage);
    return()=>{alive=false;clearInterval(interval);window.removeEventListener("online",sync);document.removeEventListener("visibilitychange",onVisibility);window.removeEventListener("storage",onStorage);};
  },[storageKey,persist]);
  const change = useCallback((values: Record<string,unknown>) => {
    for (const [key,value] of Object.entries(values)) {
      if (!cellValueSchema(key).safeParse(value).success) throw new Error(`Invalid value for ${key}`);
      const cell = {value,stamp:clock.current=Math.max(Date.now(),clock.current+1),actor:actor.current};
      current.current[key]=cell;pending.current[key]=cell;
    }
    persist();setStatus(navigator.onLine ? "Changes saved · waiting to sync" : "Offline · saved on this device");
    window.setTimeout(()=>void retry.current(),300);
  },[persist]);
  return { cells,change,ready,status,sync:()=>retry.current() };
}

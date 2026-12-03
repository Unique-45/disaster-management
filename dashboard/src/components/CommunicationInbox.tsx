'use client';

import { useEffect, useRef, useState } from 'react';
type Client = <T>(path: string, init?: RequestInit) => Promise<T>;
type Entry = { id:string; kind:string; synthetic:boolean; state:string; priority:number; eventAt:string; acknowledgedAt:string|null;
  attempts:{state:string;tries:number}[]; hasDestination?:boolean };
type Page = {items:Entry[];nextCursor:string|null};
export type NotificationDestination = { kind: 'CASE' | 'INCIDENT' | 'ASSIGNMENT' | 'GROUND_REPORT' | 'PENALTY' | 'COMMUNITY_MATCH'; id: string };
const label = (v:string) => v.replaceAll('_',' ').toLowerCase();

export default function CommunicationInbox({client,showSummary=false,onOpen}:{client:Client;showSummary?:boolean;
  onOpen?:(destination:NotificationDestination)=>Promise<void> | void}) {
  const ref = useRef(client);
  ref.current = client;
  const [page,setPage] = useState<Page>();
  const [summary,setSummary] = useState<{queued:number;processed:number;attempts:{state:string;count:number}[]}>();
  const [older,setOlder] = useState<Entry[]>([]);
  const [cursor,setCursor] = useState<string|null>();
  const [status,setStatus] = useState('Connecting');
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let timer:ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const data = await ref.current<Page>('/notifications');
        if (active) { setPage(data); setStatus('Connected'); }
        if (showSummary) {
          try {
            const counts = await ref.current<NonNullable<typeof summary>>('/notifications/summary');
            if(active)setSummary(counts);
          } catch { if(active)setSummary(undefined); }
        }
      } catch {
        if (active) { setStatus('Disconnected · retrying'); setPage(undefined); setSummary(undefined); setOlder([]); setCursor(undefined); }
      } finally { if (active) timer=setTimeout(read,10000); }
    }
    void read();
    return () => {active=false;clearTimeout(timer);};
  },[revision,showSummary]);
  const entries = Array.from(new Map([...older, ...(page?.items ?? [])].map(e => [e.id,e])).values()).sort((a,b)=>b.eventAt.localeCompare(a.eventAt) || b.id.localeCompare(a.id));
  async function act(id:string,action:string) {
    setBusy(true);
    try {
      await ref.current('/notifications/'+id+'/'+action,{method:'POST'});
      setOlder([]);setCursor(undefined);setRevision(v=>v+1);
    } catch {setStatus('Update unavailable. Refresh to check the current state.');}
    finally {setBusy(false);}
  }
  async function openRecord(id: string) {
    setBusy(true);
    try {
      const target = await ref.current<NotificationDestination>('/notifications/'+id+'/destination');
      if (!/^[a-f0-9-]{36}$/i.test(target.id)) throw new Error('Invalid destination');
      await onOpen?.(target);
      await ref.current('/notifications/'+id+'/open', { method: 'POST' });
      setRevision(value => value + 1);
    } catch { setStatus('The linked record is unavailable or outside your current access.'); }
    finally { setBusy(false); }
  }
  const next = cursor === undefined ? page?.nextCursor : cursor;
  return <section aria-label="Communication inbox"><h2>Communication inbox</h2>
    <p role="status">{status}</p>
    <button onClick={()=>{setOlder([]);setCursor(undefined);setRevision(v=>v+1);}}>Refresh communication</button>
    {summary && <p>Exercise processing · {summary.queued} queued · {summary.processed} processed
      {summary.attempts.map(a=><span key={a.state}> · {a.count} {label(a.state)}</span>)}</p>}
    {page && !entries.length && <p>No notifications in your current scope.</p>}
    {entries.map(e=><article key={e.id}><strong>{e.synthetic && 'Exercise · '}{e.priority===3 && 'Urgent · '}{label(e.kind)}</strong>
      <p>{new Date(e.eventAt).toLocaleString()} · {label(e.state)}{e.acknowledgedAt && ' · '+new Date(e.acknowledgedAt).toLocaleString()}</p>
      {e.attempts.map((a,i)=><small key={i}>Exercise push · {label(a.state)} · attempts {a.tries} </small>)}
      {onOpen && e.hasDestination && e.state !== 'EXPIRED' && <button disabled={busy} onClick={() => void openRecord(e.id)}>Open linked record</button>}
      {e.state==='INBOX_AVAILABLE' && <button disabled={busy} onClick={()=>void act(e.id,'open')}>Mark read</button>}
      {['READ','INBOX_AVAILABLE'].includes(e.state) && <button disabled={busy} onClick={()=>void act(e.id,'acknowledge')}>Acknowledge notification</button>}
    </article>)}
    {next && <button disabled={busy} onClick={async()=>{
      setBusy(true);
      try {const data=await ref.current<Page>('/notifications?before='+next);setOlder(o=>[...o,...data.items]);setCursor(data.nextCursor);}
      catch {setStatus('History unavailable. Refresh to recover.');}
      finally {setBusy(false);}
    }}>Older notifications</button>}
  </section>;
}

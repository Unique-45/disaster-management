'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';

const root = '/v1/private-cases';
const label = (value: string) => value.toLowerCase().replaceAll('_', ' ');
const actionNames: Record<string, string> = {
  ASSIGN_REVIEWER: 'Assign or replace reviewer', OPEN_REVIEW: 'Open review', REQUEST_INFORMATION: 'Request information',
  VERIFY_CASE: 'Verify missing-person report', REJECT_CASE: 'Reject missing-person report', RECORD_RELATED: 'Record related case',
  VERIFY_GUARDIAN: 'Record verified guardian or contact', ASSIGN_SEARCH: 'Assign search team',
  DECLINE_MATCH: 'Decline proposed match', CONFIRM_FOUND: 'Confirm person located', REUNITE: 'Confirm safe reunion',
  LINK_SIGHTING: 'Link an unassigned sighting', REVIEW_SIGHTING: 'Open sighting review', VERIFY_SIGHTING: 'Verify sighting', REJECT_SIGHTING: 'Reject sighting',
  DISCLOSURE_RECORD: 'Record exceptional disclosure authorization', ASSESS_ELIGIBILITY: 'Record eligibility assessment',
  APPROVE: 'Authorize compensation', REJECT: 'Reject compensation application', START_DISBURSEMENT: 'Record payment processing',
  SEARCH_UPDATE: 'Record search progress', PROPOSE_MATCH: 'Recommend a possible match',
  CLOSE: 'Close case', REOPEN: 'Reopen case', PURGE: 'Purge expired evidence'
};
type Item = { id: string; reference: string; kind: string; status: string; revision: number; jurisdictionKey: string;
  policyVersion: string; currency: string; approvedMinor: number | null };
type Detail = Item & {
  details?: Record<string, unknown>; files: { id: string; category: string; version: number }[];
  settlement?: { source: string; reference: string; settledAt: string };
  schemeDocuments?: { key: string; label: string; format: string }[];
  changes: { revision: number; action: string; status: string; createdAt: string; actorId?: string; review?: Record<string, unknown> }[];
  actions: { name: string; actor: string }[];
  sightings: { id: string; status: string; details?: Record<string, unknown> }[];
  related: Item[]; reviewerId?: string; reviewers: { id: string; displayName?: string }[];
};
async function query<T>(path: string, init?: RequestInit) {
  const result = await request<T>(root + path, init);
  if (result.error) throw new Error(result.error);
  return result.data;
}
function fields(value?: Record<string, unknown>) {
  return value && <dl>{Object.entries(value).map(([key, entry]) => <div key={key}>
    <dt><strong>{key.replace(/([A-Z])/g, ' $1').toLowerCase()}</strong></dt>
    <dd>{entry && typeof entry === 'object' ? JSON.stringify(entry) : String(entry)}</dd>
  </div>)}</dl>;
}

export default function PrivateCaseDesk({ teams = [], responder = false, client, initialCaseId }: {
  teams?: { id: string; name: string }[];
  responder?: boolean;
  client?: <T>(path: string, init?: RequestInit) => Promise<T>;
  initialCaseId?: string;
}) {
  const loadCase = <T,>(path: string, init?: RequestInit) => client ? client<T>('/private-cases' + path, init) : query<T>(path, init);
  const [unlinked, setUnlinked] = useState<{ id: string; jurisdictionKey: string; canRead: boolean; canPurge: boolean }[]>([]);
  const [lead, setLead] = useState<{ details: Record<string, unknown>; photo?: string }>();
  const [items, setItems] = useState<Item[]>([]);
  const [casePage, setCasePage] = useState<{ filters: string; nextCursor?: string }>();
  const [detail, setDetail] = useState<Detail>();
  const [kind, setKind] = useState(responder ? 'MISSING_PERSON' : '');
  const [status, setStatus] = useState('');
  const [reference, setReference] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState('');
  const [document, setDocument] = useState<{ content?: string; mediaType: string;
    extraction?: { pages: string[]; parserVersion: string; quality: string; sourceSha256: string } }>();
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [pending, setPending] = useState<{ signature: string; requestId: string }>();
  const [pendingUpload, setPendingUpload] = useState<{ signature: string; requestId: string }>();
  const [exportJurisdiction, setExportJurisdiction] = useState('');
  const [exportPage, setExportPage] = useState<{ jurisdiction: string; cursor: string }>();
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await work(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Private cases are unavailable.'); }
    finally { setBusy(false); }
  }
  async function load(cursor?: string) {
    const params = new URLSearchParams(cursor ? casePage?.filters : undefined);
    if (!cursor) {
      if (kind) params.set('kind', kind);
      if (status.trim()) params.set('status', status.trim().toUpperCase().replaceAll(' ', '_'));
      if (reference.trim()) params.set('q', reference.trim());
    }
    const filters = params.toString();
    if (cursor) params.set('cursor', cursor);
    const result = await loadCase<{ items: Item[]; nextCursor?: string | null }>('?' + params.toString());
    setItems(old => cursor
      ? Array.from(new Map([...old, ...result.items].map(item => [item.id, item])).values())
      : result.items);
    setCasePage({ filters, nextCursor: result.nextCursor === undefined && result.items.length === 50
      ? result.items.at(-1)?.id : result.nextCursor ?? undefined });
    if (!cursor && !responder) setUnlinked((await loadCase<{ items: typeof unlinked }>('/sightings')).items);
  }
  useEffect(() => { void run(load); }, []);
  useEffect(() => { if (initialCaseId) void run(() => open(initialCaseId)); }, [initialCaseId]);
  async function open(id: string) {
    setDocument(undefined);
    setLead(undefined);
    setChoice('');
    setSelectedFiles([]);
    setDetail(await loadCase<Detail>('/' + id));
  }
  async function act(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const form = new FormData(event.currentTarget);
    const reason = String(form.get('reason') || '').trim();
    const authorityReference = String(form.get('authorityReference') || '').trim();
    const subjectId = String(form.get('subjectId') || '').trim();
    const eligibility = String(form.get('eligibility') || '');
    const amount = form.get('amountMinor');
    const documentKeys = form.getAll('documentKey');
    const payload = {
      revision: detail.revision, action: choice, reason,
      ...(subjectId && { subjectId }), ...(authorityReference && { authorityReference }),
      ...(amount && { amountMinor: Number(amount) }),
      ...(selectedFiles.length > 0 && { evidenceIds: selectedFiles }),
      ...(documentKeys.length > 0 && { documentKeys }),
      ...(form.has('verifiedContact') && { verifiedContact: true }),
      ...(form.has('pdfSourceConfirmed') && { pdfSourceConfirmed: true }),
      ...(eligibility && { eligibility, checklist: {
        identity: form.has('identity'), disaster: form.has('disaster'), damage: form.has('damage')
      } })
    };
    const signature = JSON.stringify([detail.id, payload]);
    const requestId = pending?.signature === signature ? pending.requestId : crypto.randomUUID();
    setPending({ signature, requestId });
    await run(async () => {
      await loadCase('/' + detail.id, { method: 'PATCH', body: JSON.stringify({ ...payload, requestId }) });
      setPending(undefined);
      await open(detail.id);
      await load();
      setMessage('Action recorded.');
    });
  }
  async function upload(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (!detail) return;
    const data = new FormData(form.currentTarget);
    const file = data.get('photo');
    const note = String(data.get('note') || '').trim();
    await run(async () => {
      let content = note;
      let mediaType = 'text/plain';
      if (file instanceof File && file.size) {
        if (file.size > 600000) throw new Error('Choose a JPEG or PNG of 600 KB or less.');
        const bytes = new Uint8Array(await file.arrayBuffer());
        content = btoa(Array.from(bytes, value => String.fromCharCode(value)).join(''));
        mediaType = 'image/jpeg';
      }
      if (!content) throw new Error('Enter a note or select an image.');
      const signature = JSON.stringify([detail.id, content, mediaType]);
      const requestId = pendingUpload?.signature === signature ? pendingUpload.requestId : crypto.randomUUID();
      setPendingUpload({ signature, requestId });
      await loadCase('/' + detail.id + '/evidence', { method: 'POST',
        body: JSON.stringify({ requestId, content, mediaType }) });
      setPendingUpload(undefined);
      await open(detail.id);
      setMessage('Evidence recorded.');
    });
  }
  async function exportCompensation(next = false) {
    const jurisdiction = next ? exportPage?.jurisdiction : exportJurisdiction.trim();
    if (!jurisdiction) return;
    const params = new URLSearchParams({ jurisdiction });
    if (next && exportPage) params.set('cursor', exportPage.cursor);
    const data = await loadCase<{ exportId: string; items: unknown[]; nextCursor: string | null }>(
      '/compensation-export?' + params.toString());
    const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const download = window.document.createElement('a');
    download.href = url;
    download.download = `compensation-${data.exportId}.json`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportPage(data.nextCursor ? { jurisdiction, cursor: data.nextCursor } : undefined);
    setMessage(`Exported ${data.items.length} compensation records.`);
  }

  return <section className="card">
    <h2>{responder ? 'Assigned missing-person searches' : 'Missing persons and compensation'}</h2>
    <form onSubmit={event => { event.preventDefault(); void run(load); }}>
      {!responder && <label>Case type <select value={kind} onChange={event => setKind(event.target.value)}>
        <option value="">All cases</option><option value="MISSING_PERSON">Missing persons</option>
        <option value="COMPENSATION">Compensation</option>
      </select></label>}{' '}
      <label>Status <input value={status} onChange={event => setStatus(event.target.value)} /></label>{' '}
      <label>Case reference <input value={reference} onChange={event => setReference(event.target.value)} /></label>{' '}
      <button disabled={busy}>Search</button>
    </form>
    {message && <p role="status">{message}</p>}
    {!responder && <details>
      <summary>Compensation export</summary>
      <form onSubmit={event => { event.preventDefault(); void run(() => exportCompensation()); }}>
        <label>Jurisdiction key <input required pattern="[a-z0-9][a-z0-9\-]{0,63}" maxLength={64}
          value={exportJurisdiction} onChange={event => { setExportJurisdiction(event.target.value); setExportPage(undefined); }} /></label>{' '}
        <button disabled={busy}>Download case summary</button>
      </form>
      {exportPage && <button disabled={busy} onClick={() => void run(() => exportCompensation(true))}>Download next page</button>}
    </details>}
    {unlinked.length > 0 && <section><h3>Unlinked sightings</h3><ul>{unlinked.map(sighting => <li key={sighting.id}>
      {sighting.canRead ? <button disabled={busy} onClick={() => void run(async () => {
        setLead(await loadCase('/sightings/' + sighting.id));
      })}>{sighting.id}</button> : sighting.id} · {sighting.jurisdictionKey}{' '}
      {sighting.canPurge && <button disabled={busy} onClick={() => void run(async () => {
        await loadCase('/sightings/' + sighting.id, { method: 'PATCH' });
        setLead(undefined);
        await load();
        setMessage('Expired sighting evidence purged.');
      })}>Purge expired evidence</button>}
    </li>)}</ul>{fields(lead?.details)}{lead?.photo && <img alt="Unlinked sighting evidence"
      src={'data:image/jpeg;base64,' + lead.photo} style={{ maxWidth: 360 }} />}</section>}
    {items.length === 0 && <p>No cases in this queue.</p>}
    <ul>{items.map(item => <li key={item.id}>
      <button disabled={busy} onClick={() => void run(() => open(item.id))}>{item.reference}</button>
      {' '}{label(item.kind)} · {item.jurisdictionKey} · {label(item.status)}
    </li>)}</ul>
    {casePage?.nextCursor && <button disabled={busy} onClick={() => void run(() => load(casePage.nextCursor))}>Load more</button>}
    {detail && <article key={detail.id}>
      <h3>{detail.reference}</h3>
      <p>{label(detail.status)} · Policy {detail.policyVersion}{detail.approvedMinor != null &&
        <> · Authorized {detail.approvedMinor} minor units ({detail.currency})</>}</p>
      {detail.status === 'PAYMENT_PROCESSING' && <p>Processing recorded. Settlement is unverified.</p>}
      {detail.settlement && <p>Settlement verified · {detail.settlement.source} · {detail.settlement.reference} · {new Date(detail.settlement.settledAt).toLocaleString()}</p>}
      {detail.reviewerId && <p>Assigned reviewer {detail.reviewerId}</p>}
      {fields(detail.details)}
      {detail.related.length > 0 && <><h4>Potential related records</h4><ul>{detail.related.map(item =>
        <li key={item.id}><button onClick={() => void run(() => open(item.id))}>{item.reference}</button> · {label(item.status)}</li>)}</ul></>}
      {detail.sightings.length > 0 && <><h4>Sightings</h4>{detail.sightings.map(sighting => <article key={sighting.id}>
        <strong>{label(sighting.status)}</strong> {sighting.id}{fields(sighting.details)}
      </article>)}</>}
      {detail.files.length > 0 && <><h4>Evidence</h4><ul>{detail.files.map(file => <li key={file.id}>
        <label><input type="checkbox" checked={selectedFiles.includes(file.id)} onChange={event =>
          setSelectedFiles(old => event.target.checked ? [...old, file.id] : old.filter(id => id !== file.id))} /> Cite in decision</label>{' '}
        <button disabled={busy} onClick={() => void run(async () => {
          setDocument(await loadCase('/' + detail.id + '/evidence/' + file.id));
        })}>{label(file.category)} {file.version}</button>
      </li>)}</ul></>}
      {document?.mediaType === 'image/jpeg' && <img alt="Protected case evidence" src={'data:image/jpeg;base64,' + document.content} style={{ maxWidth: 360 }} />}
      {document?.mediaType === 'text/plain' && <p style={{ whiteSpace: 'pre-wrap' }}>{document.content}</p>}
      {document?.extraction && <section aria-label="PDF extraction">
        <p>Extracted text requires independent source verification. Extraction quality {label(document.extraction.quality)}.</p>
        <p>Parser {document.extraction.parserVersion} · Source SHA-256 <code>{document.extraction.sourceSha256}</code></p>
        {document.extraction.pages.map((page, index) => <div key={index}>
          <h5>Page {index + 1}</h5><p style={{ whiteSpace: 'pre-wrap' }}>{page || 'No selectable text on this page.'}</p>
        </div>)}
      </section>}
      {detail.actions.some(action => action.actor === 'REVIEW' || action.actor === 'RESPONDER') && <form onSubmit={upload}>
        <label>Evidence note <textarea name="note" maxLength={8192} /></label>{' '}
        <label>JPEG or PNG <input name="photo" type="file" accept="image/jpeg,image/png" /></label>{' '}
        <button disabled={busy}>Add evidence</button>
      </form>}
      {responder && <form onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const payload = {
          requestId: crypto.randomUUID(), reference: detail.reference, declaration: true, locationAuthorized: true,
          description: String(form.get('description')), seenAt: new Date(String(form.get('seenAt'))).toISOString(),
          location: { latitude: Number(form.get('latitude')), longitude: Number(form.get('longitude')),
            label: String(form.get('location')), provenance: 'REPORTED_COORDINATES' }
        };
        void run(async () => {
          await loadCase('/sightings', { method: 'POST', body: JSON.stringify(payload) });
          await open(detail.id);
          setMessage('Sighting submitted for review.');
        });
      }}>
        <h4>Record a sighting</h4>
        <label>Observed information <textarea name="description" required maxLength={1000} /></label>
        <label>Local sighting date and time <input name="seenAt" type="datetime-local" required /></label>
        <label>Reported place <input name="location" required maxLength={200} /></label>
        <label>Latitude <input name="latitude" type="number" min="-90" max="90" step="any" required /></label>
        <label>Longitude <input name="longitude" type="number" min="-180" max="180" step="any" required /></label>
        <label><input name="declaration" type="checkbox" required /> I am authorized to share this information</label>
        <button disabled={busy}>Submit sighting</button>
      </form>}
      <h4>Case history</h4>
      <ol>{detail.changes.map(change => <li key={change.revision}>
        {label(change.action)} · {label(change.status)} · {new Date(change.createdAt).toLocaleString()}
        {change.actorId && <> · {change.actorId}</>}{fields(change.review)}
      </li>)}</ol>
      {detail.actions.length > 0 && <form key={detail.revision} onSubmit={act}>
        <label>Action <select value={choice} onChange={event => setChoice(event.target.value)} required>
          <option value="">Select an action</option>
          {detail.actions.map(item => <option key={item.name} value={item.name}>{actionNames[item.name] ?? label(item.name)}</option>)}
        </select></label>{' '}
        {choice === 'REQUEST_INFORMATION' && !!detail.schemeDocuments?.length && <fieldset>
          <legend>Requested scheme documents</legend>
          {detail.schemeDocuments.map(document => <label key={document.key}><input type="checkbox" name="documentKey"
            value={document.key} />{document.label} · {document.format} </label>)}
        </fieldset>}
        {choice === 'ASSIGN_REVIEWER' && <label>Reviewer <select name="subjectId" required>
          <option value="">Select eligible reviewer</option>{detail.reviewers.map(reviewer =>
            <option key={reviewer.id} value={reviewer.id}>{reviewer.displayName || reviewer.id}</option>)}
        </select></label>}
        {choice === 'RECORD_RELATED' && <label>Related case <select name="subjectId" required>
          <option value="">Select case</option>{detail.related.map(related =>
            <option key={related.id} value={related.id}>{related.reference}</option>)}
        </select></label>}
        {choice === 'ASSIGN_SEARCH' && <label>Search team <select name="subjectId" required>
          <option value="">Select team</option>{teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select></label>}
        {choice === 'LINK_SIGHTING' && <label>Unlinked sighting <select name="subjectId" required>
          <option value="">Select sighting</option>{unlinked.filter(s => s.jurisdictionKey === detail.jurisdictionKey).map(s =>
            <option key={s.id} value={s.id}>{s.id}</option>)}
        </select></label>}
        {['REVIEW_SIGHTING', 'VERIFY_SIGHTING', 'REJECT_SIGHTING'].includes(choice) &&
          <label>Sighting <select name="subjectId" required><option value="">Select sighting</option>
            {detail.sightings.map(s => <option key={s.id} value={s.id}>{s.id} · {label(s.status)}</option>)}
          </select></label>}
        {['VERIFY_GUARDIAN', 'CONFIRM_FOUND', 'REUNITE', 'DISCLOSURE_RECORD', 'APPROVE', 'REJECT', 'START_DISBURSEMENT'].includes(choice) &&
          <label>Authority or verification reference <input name="authorityReference" maxLength={160} required /></label>}
        {['VERIFY_GUARDIAN', 'REUNITE', 'DISCLOSURE_RECORD'].includes(choice) &&
          <label><input type="checkbox" name="verifiedContact" required /> Contact verified</label>}
        {choice === 'APPROVE' && <label>Amount in {detail.currency} minor units <input name="amountMinor" type="number" min="1" step="1" required /></label>}
        {choice === 'ASSESS_ELIGIBILITY' && <>
          <label>Eligibility <select name="eligibility" required><option value="ELIGIBLE">Eligible</option><option value="INELIGIBLE">Ineligible</option></select></label>
          <label><input type="checkbox" name="identity" /> Identity verified</label>
          <label><input type="checkbox" name="disaster" /> Disaster verified</label>
          <label><input type="checkbox" name="damage" /> Damage verified</label>
          {detail.files.some(file => selectedFiles.includes(file.id) && file.category.endsWith('_PDF')) && <>
            <label>Independent source reference <input name="authorityReference" maxLength={160} required /></label>
            <label><input type="checkbox" name="pdfSourceConfirmed" required /> Compared the extracted content with the independently confirmed source</label>
          </>}
        </>}
        <label>Reason <textarea name="reason" required maxLength={1000} /></label>{' '}
        <button disabled={busy || !choice}>Record action</button>
      </form>}
    </article>}
  </section>;
}

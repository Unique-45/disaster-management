import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import GroundReportDesk from '../components/GroundReportDesk';
import { request } from '../lib/api';

vi.mock('../lib/api', () => ({ request: vi.fn() }));

it('FR-OBS-03/04 opens each committed photograph and submits an attributable review', async () => {
  const root = '/v1/operations/ground-reports';
  const now = '2026-12-02T00:00:00.000Z';
  const report = {
    id: 'one', revision: 1, type: 'FLOOD', status: 'RECEIVED', observedAt: null,
    createdAt: now, description: 'Flood water over the lower footpath.', submittedPhotoCount: 2
  };
  const photo = {
    reportId: 'one', sourceFormat: 'jpeg', sourceBytes: 300,
    sourceWidth: 16, sourceHeight: 16, sourceSha256: 'source-digest', derivativeSha256: 'stored-digest'
  };
  const client = vi.mocked(request);
  client.mockImplementation(async <T,>(path: string) => {
    let data: unknown = { items: [report] };
    if (path.endsWith('/photos')) data = {
      items: [{ ...photo, position: 1 }, { ...photo, position: 2 }],
      evidenceComplete: true, activeReportId: 'one', revision: 1, responses: []
    };
    if (path.match(/photos\/[12]$/)) data = { jpegBase64: 'aGVsbG8=', integrityVerified: true };
    if (path.endsWith('/history')) data = { items: [] };
    if (path.endsWith('/review')) data = report;
    return { data: data as T, isMock: false };
  });
  render(<GroundReportDesk />);
  fireEvent.click(await screen.findByRole('button', { name: 'Open report' }));
  await screen.findByText('Photograph set committed.');
  fireEvent.click(screen.getByRole('button', { name: 'View photograph 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'View photograph 2' }));
  await screen.findByAltText('Ground observation photograph 1');
  await screen.findByAltText('Ground observation photograph 2');
  expect(screen.getAllByText('Stored derivative integrity verified.')).toHaveLength(2);
  fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'VERIFIED' } });
  fireEvent.change(screen.getByLabelText('Useful observation for ground intelligence'), { target: { value: 'true' } });
  fireEvent.change(screen.getByLabelText('Internal evidence and decision reason'), { target: { value: 'Both photos show the flood limit.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }));
  await waitFor(() => expect(client).toHaveBeenCalledWith(root + '/one/review', {
    method: 'PATCH',
    body: JSON.stringify({
      revision: 1, status: 'VERIFIED', notes: 'Both photos show the flood limit.',
      useful: true, incidentId: null, relatedId: null
    })
  }));
});

it('shows a revision-bound advisory, failed attempts and a scoped reassessment request', async () => {
  const { default: AssessmentHistory } = await import('../components/GroundAssessmentHistory');
  const client = vi.mocked(request);
  client.mockClear();
  const now = '2026-12-02T00:00:00Z';
  const result = {schemaVersion:'ground-model-1/v1',generatedAt:now,submissionId:'child',photoSetId:'original',
    label:'uncertain',indicators:[],trainingData:'SIMULATED',textObservations:['fire'],evidenceRevision:3,
    consistency:'IMAGE_UNAVAILABLE',explanation:'No image classification was available.',limitations:['Synthetic test'],
    images:[{position:1,status:'unreadable'}], duplicateIndicators:[]};
  client.mockResolvedValue({isMock:false,data:{state:'FAILED',submissionId:'child',generation:2,evidenceRevision:3,
    items:[{id:'attempt',reportId:'child',generation:2,attempt:1,createdAt:now,outcome:'IMAGE_UNAVAILABLE',result},
      {id:'outage',reportId:'child',generation:1,attempt:1,createdAt:now,outcome:'SERVICE_UNAVAILABLE',result:null}]}});
  render(<AssessmentHistory report={{id:'original'}}/>);
  await screen.findByText('Photograph 1 · unreadable');
  expect(screen.getByText(/SERVICE_UNAVAILABLE/)).toBeTruthy();
  expect(screen.getByText(/Independent human review required/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Request reassessment'}));
  await waitFor(()=>expect(client).toHaveBeenCalledWith('/v1/operations/ground-reports/original/assess',{
    method:'POST',body:JSON.stringify({generation:2,submissionId:'child'})
  }));
});

it('shows an eligible but disabled policy without offering credit', async () => {
  const {default: GroundRewardReview} = await import('../components/GroundRewardReview');
  vi.mocked(request).mockResolvedValue({isMock:false,data:{state:'DISABLED',version:'ground-v1',
    reason:'DISABLED',eligibility:'ELIGIBLE',entries:[],utcDate:'2026-12-02',used:0}});
  render(<GroundRewardReview reportId="reviewed"/>);
  await screen.findByText(/Issuance disabled/);
  expect(screen.getByText(/Human review eligibility · eligible/)).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Authorize five points'})).toBeNull();
});

it('submits independent appeal disposition through the scoped penalty action', async () => {
  const { default: GroundPenaltyReview } = await import('../components/GroundPenaltyReview');
  const client = vi.mocked(request);
  client.mockClear();
  const path = '/v1/operations/ground-reports/finding/penalty';
  const base = { policyActive: true, revision: 2, case: { id: 'penalty-case', status: 'APPEALED', points: 7,
    evidenceRef: 'Review 2', noticeReason: 'Independent finding', policy: { version: 'fixture' }, events: [], entries: [] } };
  client.mockResolvedValueOnce({ isMock: false, data: base });
  client.mockResolvedValueOnce({ isMock: false, data: { ...base, case: { ...base.case, status: 'OVERTURNED' } } });
  render(<GroundPenaltyReview reportId="finding" />);
  await screen.findByText(/Proposed deduction 7 points/);
  fireEvent.change(screen.getByLabelText('Case action'), { target: { value: 'OVERTURN' } });
  fireEvent.change(screen.getByLabelText('Decision reason'), { target: { value: 'Independent evidence supports the appeal.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Record penalty action' }));
  await screen.findByText(/overturned · Proposed deduction/);
  expect(client).toHaveBeenLastCalledWith(path, { method: 'POST', body: JSON.stringify({
    action: 'OVERTURN', reason: 'Independent evidence supports the appeal.'
  }) });
});

import React from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import CommunicationInbox from '../components/CommunicationInbox';

describe('FR-NOTIF-01 notification history',()=>{
  it('resolves a linked record only after the recipient requests it', async () => {
    const target = { kind: 'CASE', id: 'b2ba218d-79f7-45be-ada7-fcbda8c70185' };
    const row = { id: 'notice', kind: 'PRIVATE_CASE_SUBMITTED', synthetic: false, priority: 1,
      eventAt: '2026-12-01T09:00:00Z', state: 'INBOX_AVAILABLE', attempts: [], hasDestination: true };
    const onOpen = vi.fn();
    let authorized = false;
    const client = vi.fn(async (path: string) => {
      if (path.endsWith('/destination')) {
        if (!authorized) throw new Error('Not found');
        return target;
      }
      return { items: [row], nextCursor: null };
    });
    render(<CommunicationInbox client={client as never} onOpen={onOpen} />);
    const button = await screen.findByText('Open linked record');
    expect(client).not.toHaveBeenCalledWith('/notifications/notice/destination');
    fireEvent.click(button);
    await screen.findByText(/outside your current access/);
    expect(onOpen).not.toHaveBeenCalled();
    authorized = true;
    fireEvent.click(button);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(target));
    await waitFor(() => expect(client).toHaveBeenCalledWith('/notifications/notice/open', { method: 'POST' }));
  });
  it('recovers scoped history after disconnect and records a separate acknowledgement', async()=>{
    const row={id:'one',kind:'RESCUE_ASSIGNMENT',synthetic:true,priority:3,eventAt:'2026-12-01T09:00:00Z',
      state:'INBOX_AVAILABLE',acknowledgedAt:null,attempts:[{state:'PROVIDER_ACCEPTED',tries:1}]};
    let connected=false;
    const client=vi.fn(async(path:string)=>{
      if(!connected) throw new Error('offline');
      if(path.endsWith('/acknowledge'))row.state='ACKNOWLEDGED';
      return {items:[row],nextCursor:null};
    });
    const view=render(<CommunicationInbox client={client as never}/>);
    await screen.findByText(/Disconnected/);
    connected=true;
    fireEvent.click(screen.getByText('Refresh communication'));
    await screen.findByText(/Urgent · rescue assignment/);
    expect(screen.getByText(/provider accepted/)).toBeTruthy();
    fireEvent.click(screen.getByText('Acknowledge notification'));
    await waitFor(()=>expect(client).toHaveBeenCalledWith('/notifications/one/acknowledge',{method:'POST'}));
    await screen.findByText(/ · acknowledged/);
    await act(async()=>view.unmount());
  });
});

import React from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import CommunicationInbox from '../components/CommunicationInbox';

describe('FR-NOTIF-01 notification history',()=>{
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

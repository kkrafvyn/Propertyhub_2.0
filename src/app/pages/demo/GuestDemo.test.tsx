import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { expect, it, vi } from 'vitest';
vi.mock('../../../lib/mobile-app', () => ({isBusinessMobileApp: () => true}));
import { GuestDemo } from './GuestDemo';
it('lets a guest browse a sample property and review an enquiry without authentication or network calls', () => {
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Demo must work offline'));
  vi.spyOn(window,'scrollTo').mockImplementation(() => {});
  render(<MemoryRouter><GuestDemo /></MemoryRouter>);
  fireEvent.click(screen.getByRole('heading',{name:'East Legon Hills Prime Sanctuary'}));
  expect(screen.getByText('Sample units')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Try a viewing enquiry'}));
  expect(screen.getByRole('status').textContent).toContain('No message was sent');
  fireEvent.click(screen.getByRole('button',{name:'Enquiries'}));
  expect(screen.getByText('Your demo enquiry')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button',{name:'Mark reviewed'})[0]);
  expect(screen.getByText('Reviewed')).toBeTruthy();
  expect(network).not.toHaveBeenCalled();
  network.mockRestore();
});

it('provides profile, preferences, and a working sign-out action', () => {
  render(<MemoryRouter initialEntries={['/demo']}><Routes><Route path="/demo" element={<GuestDemo/>}/><Route path="/login" element={<div>Login screen</div>}/></Routes></MemoryRouter>);
  expect(screen.queryByText('Exit demo')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Account menu'}));
  fireEvent.click(screen.getByRole('button',{name:'Profile',exact:true}));
  expect(screen.getByText(/Sample workspace account/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Account menu'}));
  fireEvent.click(screen.getByRole('button',{name:'Settings',exact:true}));
  const preference=screen.getByRole('checkbox',{name:'Notification preview'}) as HTMLInputElement;
  fireEvent.click(preference);expect(preference.checked).toBe(false);
  fireEvent.click(screen.getByRole('button',{name:'Sign out',exact:true}));
  expect(screen.getByText('Login screen')).toBeTruthy();
});

it('connects draft listing creation to Properties without publishing', () => {
  const network = vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Offline preview'));
  render(<MemoryRouter><GuestDemo/></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Listings',exact:true}));
  fireEvent.change(screen.getByLabelText('Property name'),{target:{value:'New sample apartment'}});
  fireEvent.change(screen.getByLabelText('Location'),{target:{value:'Accra'}});
  fireEvent.click(screen.getByRole('button',{name:'Save draft listing'}));
  expect(screen.getByRole('status').textContent).toContain('not published');
  fireEvent.click(screen.getByRole('button',{name:'Properties',exact:true}));
  expect(screen.getByRole('heading',{name:'New sample apartment'})).toBeTruthy();
  expect(network).not.toHaveBeenCalled();network.mockRestore();
});

it('keeps replies, reporting, blocking and payment simulation local', () => {
  const network = vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Offline preview'));
  render(<MemoryRouter><GuestDemo/></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Messages',exact:true}));
  fireEvent.change(screen.getByLabelText('Reply'),{target:{value:'Friday works for me.'}});
  fireEvent.click(screen.getByRole('button',{name:'Send reply'}));
  expect(screen.getByText('Friday works for me.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Report conversation'}));
  fireEvent.click(screen.getByRole('button',{name:'Submit sample report'}));
  expect(screen.getByRole('status').textContent).toContain('No moderation request was sent');
  fireEvent.click(screen.getByRole('button',{name:'Block contact'}));
  expect(screen.queryByLabelText('Reply')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'All features'}));
  fireEvent.click(screen.getByRole('button',{name:'Payments',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Preview payment'}));
  expect(screen.getByText('No money will be charged or transferred.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Simulate payment'}));
  expect(screen.getByText(/Not proof of payment/)).toBeTruthy();
  expect(network).not.toHaveBeenCalled();network.mockRestore();
});

it('provides working maintenance, document and verification previews', () => {
  render(<MemoryRouter><GuestDemo/></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Maintenance',exact:true}));
  fireEvent.change(screen.getByLabelText('Issue'),{target:{value:'Replace hallway light'}});
  fireEvent.click(screen.getByRole('button',{name:'Create request'}));
  fireEvent.change(screen.getByRole('combobox',{name:'Status for Replace hallway light'}),{target:{value:'Resolved'}});
  expect((screen.getByRole('combobox',{name:'Status for Replace hallway light'}) as HTMLSelectElement).value).toBe('Resolved');
  fireEvent.click(screen.getByRole('button',{name:'All features'}));
  fireEvent.click(screen.getByRole('button',{name:'Documents',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Property handover checklist'}));
  expect(screen.getByText('Sample document')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'All features'}));
  fireEvent.click(screen.getByRole('button',{name:'Verification',exact:true}));
  expect((screen.getByRole('button',{name:'Run sample review'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox',{name:'Use supplied sample document'}));
  fireEvent.click(screen.getByRole('button',{name:'Run sample review'}));
  expect(screen.getByText('Sample review complete')).toBeTruthy();
});

it('requires explicit confirmation to clear the preview and never deletes a real account', () => {
  const network=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Offline preview'));
  render(<MemoryRouter initialEntries={['/demo']}><Routes><Route path="/demo" element={<GuestDemo/>}/><Route path="/login" element={<div>Login screen</div>}/></Routes></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Account',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Preview account deletion'}));
  expect(screen.getByText('Only local sample changes will be discarded. No real account or records are deleted.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Type DELETE to confirm'),{target:{value:'DELETE'}});
  fireEvent.click(screen.getByRole('button',{name:'Clear preview and sign out'}));
  expect(screen.getByText('Login screen')).toBeTruthy();
  expect(network).not.toHaveBeenCalled();network.mockRestore();
});

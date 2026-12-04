import { fireEvent, render, screen } from '@testing-library/react';
import { within } from '@testing-library/dom';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('../../../lib/mobile-app', () => ({isBusinessMobileApp: () => false}));
import { GuestDemo } from './GuestDemo';
import { LocaleProvider } from '../../i18n/LocaleContext';
function start() { return render(<LocaleProvider><MemoryRouter><GuestDemo/></MemoryRouter></LocaleProvider>); }
beforeEach(()=>{vi.useFakeTimers();vi.spyOn(window,'scrollTo').mockImplementation(()=>{});});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});

it('opens sample homes, saves a home, and adds an enquiry without network access', () => {
  const network=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Preview must stay local'));
  start();
  expect(screen.getByRole('heading',{name:'Discover',exact:true})).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox',{name:'Search homes'}),{target:{value:'Cantonments'}});
  const article=screen.getByRole('heading',{name:'Cantonments Courtyard Home'}).closest('article')!;
  fireEvent.click(within(article).getByRole('button',{name:'Save property'}));
  fireEvent.click(screen.getByRole('button',{name:'Saved',exact:true}));
  fireEvent.click(screen.getByRole('link',{name:/Cantonments Courtyard Home/}));
  fireEvent.click(screen.getByRole('button',{name:'Try a viewing enquiry'}));
  expect(screen.getByRole('status').textContent).toContain('No message was sent');
  fireEvent.click(screen.getByRole('button',{name:'Enquiries',exact:true}));
  expect(screen.getByText('I would like to arrange a viewing.')).toBeTruthy();
  expect(network).not.toHaveBeenCalled();
});

it('applies the shared filter panel to local sample properties', () => {
  start();
  fireEvent.click(screen.getByRole('button',{name:'Explore',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Filters',exact:true}));
  fireEvent.change(screen.getByRole('spinbutton',{name:'Maximum price'}),{target:{value:'6000'}});
  fireEvent.click(screen.getByRole('button',{name:/Apply Filters/i}));
  expect(screen.queryByRole('heading',{name:'Cantonments Courtyard Home'})).toBeNull();
  expect(screen.getByRole('heading',{name:'East Legon Garden Apartment'})).toBeTruthy();
});

it('provides consumer features and keeps sample offers and notifications local', () => {
  const network=vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Preview must stay local'));
  start();
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  expect(screen.queryByRole('button',{name:'Team',exact:true})).toBeNull();
  expect(screen.queryByRole('button',{name:'Listings',exact:true})).toBeNull();
  for(const name of ['Trips','Reservations','Offers & applications','Wallet','Transactions','Notifications','Compare homes','Mortgage','Insurance','Services','Copilot','Messages','Leases','Payments','Verification','Account'])expect(screen.getByRole('button',{name,exact:true})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Offers & applications',exact:true}));
  fireEvent.change(screen.getByRole('spinbutton',{name:'Offer amount (GHS)'}),{target:{value:'2500000'}});
  fireEvent.click(screen.getByRole('button',{name:'Submit sample offer'}));
  expect(screen.getByText('Submitted in preview')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'All features'}));
  fireEvent.click(screen.getByRole('button',{name:'Notifications',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Mark all as read'}));
  expect(screen.getAllByText('Read · Sample notification')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button',{name:'Discover',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'More',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Offers & applications',exact:true}));
  expect(screen.getByText('Submitted in preview')).toBeTruthy();
  expect(network).not.toHaveBeenCalled();
});

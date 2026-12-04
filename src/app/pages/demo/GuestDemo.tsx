import { ConsumerReviewDemo } from "./ConsumerReviewDemo";
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Building2, LayoutDashboard, MessageSquare, Wallet, ArrowLeft, Heart, UserRound, Settings, LogOut, MoreHorizontal } from 'lucide-react';
import { PRACTICE_SANDBOX_ESTATES } from '../../../lib/practice-mode-fixtures';
import { isBusinessMobileApp } from '../../../lib/mobile-app';
import { DemoWorkflows } from './DemoWorkflows';
import type { PracticeEstate } from '../../../lib/practice-mode-fixtures';

const money = (n: number) => `GH₵ ${n.toLocaleString('en-GH')}`;
const images = ['/marketing/hero/residences-1280.webp', '/marketing/hero/interior-1280.webp'];
const initialEnquiries = [
  { name: 'Ama · sample enquiry', property: 'East Legon Hills Prime Sanctuary', message: 'Is the two-bedroom apartment available for a viewing this Friday?', status: 'New' },
  { name: 'Kofi · sample enquiry', property: 'Cantonments Signature Enclaves', message: 'Please share the lease terms and available amenities.', status: 'Viewing scheduled' },
  { name: 'Akua · sample enquiry', property: 'East Legon Hills Prime Sanctuary', message: 'I would like to learn more about the executive villa.', status: 'New' },
];

/** Public, local-only preview. Never creates a user, session, or production record. */
export function GuestDemo() {
  return isBusinessMobileApp() ? <WorkspaceGuestDemo/> : <ConsumerReviewDemo/>;
}

function WorkspaceGuestDemo() {
  const business = true;
  const [tab, setTab] = useState(business ? 'Overview' : 'Discover');
  const [selected, setSelected] = useState<string | null>(null);
  const [enquiries, setEnquiries] = useState(initialEnquiries);
  const [saved, setSaved] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [accountMenu, setAccountMenu] = useState(false);
  const [accountView, setAccountView] = useState<'profile' | 'settings' | null>(null);
  const [notifications, setNotifications] = useState(true);
  const [workflowSection, setWorkflowSection] = useState<string | null>(null);
  const [draftListings, setDraftListings] = useState<PracticeEstate[]>([]);
  const allEstates = [...PRACTICE_SANDBOX_ESTATES, ...draftListings];
  const navigate = useNavigate();
  const estate = allEstates.find(item => item.id === selected);
  const tabs = business ? ['Overview', 'Properties', 'Enquiries', 'Finance', 'More'] : ['Discover', 'Saved', 'Enquiries', 'More'];
  const icons = business ? [LayoutDashboard, Building2, MessageSquare, Wallet, MoreHorizontal] : [Building2, Heart, MessageSquare, MoreHorizontal];
  const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
  const properties = (tab === 'Saved' ? allEstates.filter(p => saved.includes(p.id)) : allEstates).filter(p => business || tab !== 'Discover' || `${p.name} ${p.location}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <main className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 text-slate-900 pb-28" style={{paddingTop:'env(safe-area-inset-top)'}}>
      <header className="relative flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
        <span className="min-w-0 truncate text-base font-semibold">BaytMiftah{business ? ' Workspace' : ''}</span>
        <button aria-label="Account menu" aria-expanded={accountMenu} onClick={() => setAccountMenu(!accountMenu)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700"><UserRound size={21}/></button>
        {accountMenu && <div className="absolute right-5 top-full z-30 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg" role="group" aria-label="Account actions">
          <p className="border-b border-slate-100 px-3 py-3 text-sm font-semibold">Review account</p>
          <button onClick={() => {setAccountView('profile');setAccountMenu(false);setSelected(null);}} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm"><UserRound size={17}/>Profile</button>
          <button onClick={() => {setAccountView('settings');setAccountMenu(false);setSelected(null);}} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm"><Settings size={17}/>Settings</button>
          <button onClick={() => navigate('/login')} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-red-700"><LogOut size={17}/>Sign out</button>
        </div>}
      </header>
      <section className="mx-auto max-w-3xl space-y-5 p-5">
        <div><p className="text-sm text-slate-500">{business ? 'Your property portfolio' : 'Find your next home'}</p><h1 style={{color:"#0f172a"}} className="mt-1 text-3xl font-semibold">{accountView ? (accountView === 'profile' ? 'Profile' : 'Settings') : estate ? estate.name : tab === 'More' ? workflowSection || 'More' : tab}</h1></div>
        {notice && <div role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}<button className="ml-3 underline" onClick={() => setNotice('')}>Dismiss</button></div>}
        {accountView ? <>
          <button onClick={() => setAccountView(null)} className="flex items-center gap-2 text-sm"><ArrowLeft size={17}/>{business ? 'Back to workspace' : 'Back to Discover'}</button>
          {accountView === 'profile' ? <div className={card}>
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-800"><UserRound size={26}/></div>
            <h2 style={{color:'#0f172a'}} className="text-xl font-semibold">App Review</h2>
            <p className="mt-2 text-sm text-slate-500">{business ? 'ws@baytmiftah.com' : 'demo@baytmiftah.com'}</p>
            <p className="mt-5 text-sm text-slate-600">Sample workspace account. Properties, people, and financial figures are fictional. Changes stay in this preview.</p>
          </div> : <div className={card}>
            <h2 style={{color:'#0f172a'}} className="font-semibold">{business ? 'Workspace preferences' : 'App preferences'}</h2>
            <label className="mt-5 flex items-center justify-between gap-4 text-sm">Notification preview<input type="checkbox" checked={notifications} onChange={event => setNotifications(event.target.checked)} className="h-5 w-5 accent-emerald-700"/></label>
            <p className="mt-3 text-xs text-slate-500">This preference lasts for this session. No real notifications are sent.</p>
            <button onClick={() => {setAccountView(null);setTab('More');setWorkflowSection('Account');}} className="mt-5 text-sm underline">Manage account</button>
            <div className="mt-5 border-t border-slate-100 pt-4 text-sm"><span className="text-slate-500">Currency</span><p className="mt-1 font-medium">Ghana cedi (GHS)</p></div>
          </div>}
          <button onClick={() => navigate('/login')} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-red-700">Sign out</button>
        </> : estate ? <>
          <button onClick={() => setSelected(null)} className="flex gap-2 items-center text-sm"><ArrowLeft size={17}/> Back to properties</button>
          <img src={images[Math.max(0,PRACTICE_SANDBOX_ESTATES.indexOf(estate))]} alt="Illustrative property interior" className="h-52 w-full rounded-2xl object-cover"/>
          <div className={card}><p className="text-slate-500">{estate.location}</p><p className="mt-2 text-xl font-semibold">From {money(Math.min(...estate.units.map(u => u.monthlyRentGhs)))}/month</p><p className="mt-3 text-sm">Illustrative property with professionally managed apartments, resident support, and viewing appointments.</p>
            <button className="mt-4 rounded-xl bg-slate-900 px-4 py-3 text-white" onClick={() => {setEnquiries([...enquiries,{name:'Your demo enquiry',property:estate.name,message:'I would like to arrange a viewing.',status:'New'}]);setNotice('Sample viewing enquiry added. No message was sent.');}}>Try a viewing enquiry</button>
          </div>
          {business && <div className={card}><h2 style={{color:"#0f172a"}} className="font-semibold">Sample units</h2>{estate.units.map(unit => <div key={unit.unitCode} className="border-b border-slate-100 py-3 last:border-0"><div className="flex justify-between text-sm font-medium"><span>{unit.unitCode} · {unit.type}</span></div><p className="mt-1 text-sm text-slate-500">{unit.status.toLowerCase()} · {money(unit.monthlyRentGhs)}/month</p></div>)}</div>}
        </> : <>
          {tab === 'Overview' && <>
            <div className="grid grid-cols-2 gap-3">{[['Properties',String(allEstates.length)],['Units','20'],['Monthly revenue',money(156000)],['Enquiries',String(enquiries.length)]].map(([label,value]) => <div key={label} className={card}><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-semibold">{value}</p></div>)}</div>
            <div className={card}><h2 style={{color:"#0f172a"}} className="font-semibold">Today in your workspace</h2><p className="mt-3 text-sm text-slate-600">Two new viewing requests need a response. One vacant apartment is ready for a new resident.</p><button className="mt-4 text-sm font-semibold underline" onClick={() => setTab('Enquiries')}>Review sample enquiries</button></div>
          </>}
          {!business && tab === 'Discover' && <label className="block text-sm font-medium">Search homes<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Area or property name" className="mt-2 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900"/></label>}
          {['Overview','Properties','Discover','Saved'].includes(tab) && <div className="space-y-4">{properties.length === 0 && <p>{tab === 'Saved' ? 'No saved properties yet. Open Discover and save a sample property.' : 'No homes match your search. Try another area.'}</p>}{properties.map((property,index) => <article key={property.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><button className="w-full text-left" onClick={() => setSelected(property.id)}><img src={images[Math.max(0,PRACTICE_SANDBOX_ESTATES.indexOf(property))]} alt="Illustrative sample property" className="h-40 w-full object-cover"/><div className="p-4"><p className="text-xs text-emerald-700">SAMPLE PROPERTY {index+1}</p><h2 style={{color:"#0f172a"}} className="mt-1 font-semibold text-lg">{property.name}</h2><p className="mt-1 text-sm text-slate-500">{property.location}</p><p className="mt-3 text-sm">{business ? `${property.totalUnits} units · ${property.occupancyRatePct}% occupancy` : `From ${money(Math.min(...property.units.map(unit => unit.monthlyRentGhs)))}/month`}</p></div></button>{!business && <button aria-label={`Save ${property.name}`} onClick={() => setSaved(saved.includes(property.id) ? saved.filter(id => id !== property.id) : [...saved,property.id])} className="flex gap-2 px-4 pb-4 text-sm"><Heart size={17} fill={saved.includes(property.id)?'currentColor':'none'}/>{saved.includes(property.id)?'Saved':'Save property'}</button>}</article>)}</div>}
          {tab === 'Enquiries' && enquiries.map((enquiry,index) => <article key={index} className={card}><div className="flex justify-between gap-2"><h2 style={{color:"#0f172a"}} className="font-semibold">{enquiry.name}</h2><span className="text-xs text-emerald-700">{enquiry.status}</span></div><p className="mt-2 text-xs text-slate-500">{enquiry.property}</p><p className="mt-3 text-sm">{enquiry.message}</p><button className="mt-4 text-sm underline" onClick={() => {setEnquiries(enquiries.map((item,i) => i===index?{...item,status:'Reviewed'}:item));setNotice('Sample enquiry marked reviewed. No contact was made.');}}>Mark reviewed</button></article>)}
          {tab === 'Finance' && <><div className={card}><p className="text-sm text-slate-500">Illustrative monthly rental revenue</p><p className="mt-2 text-3xl font-semibold">{money(156000)}</p><p className="mt-3 text-sm">Sample figures only. No bank account is connected.</p></div>{PRACTICE_SANDBOX_ESTATES.map(p => <div key={p.id} className={card}><h2 style={{color:"#0f172a"}} className="font-semibold">{p.name}</h2><p className="mt-3 text-xl">{money(p.monthlyRevenueGhs)}</p><p className="mt-1 text-xs text-slate-500">Monthly rental revenue · fictional</p></div>)}<p className="text-sm text-slate-500">Payments, identity verification, and account changes require a real account.</p></>}
        </>}
        <DemoWorkflows business={business} active={tab === 'More' && !accountView && !estate} section={workflowSection} onSectionChange={setWorkflowSection} listings={allEstates} onSignOut={() => navigate('/login')} onCreateListing={(name,location,rent) => {
          setDraftListings(items => [...items,{id:`preview-${Date.now()}`,name,location,totalUnits:1,occupancyRatePct:0,monthlyRevenueGhs:0,units:[{unitCode:'NEW-01',type:'1BR Apartment',tenantName:'Vacant',monthlyRentGhs:rent,arrearsGhs:0,status:'VACANT',meterNo:'Not assigned'}]}]);
        }}/>
      </section>
      <nav aria-label="Demo navigation" className="fixed bottom-0 inset-x-0 border-t border-slate-200 bg-white flex justify-around px-2 pt-3" style={{paddingBottom:'max(14px, env(safe-area-inset-bottom))'}}>{tabs.map((name,index) => {const Icon=icons[index];return <button key={name} onClick={() => {setTab(name);setAccountView(null);setAccountMenu(false);setSelected(null);setNotice('');window.scrollTo(0,0);}} className={`min-w-0 flex-1 flex flex-col items-center gap-1 px-1 py-1 text-xs ${tab===name?'text-emerald-700 font-semibold':'text-slate-500'}`}><Icon size={21}/>{name}</button>;})}</nav>
    </main>
  );
}

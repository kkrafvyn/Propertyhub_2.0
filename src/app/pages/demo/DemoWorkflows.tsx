import { ConsumerDemoFeatures, CONSUMER_DEMO_SECTIONS } from "./ConsumerDemoFeatures";
import { useState, type Dispatch, type SetStateAction } from 'react';
import { ArrowLeft, Building2, CalendarDays, FileText, MessageSquare, ShieldCheck, Users, Wallet, Wrench, UserRound } from 'lucide-react';

type Props = {
  business: boolean;
  active: boolean;
  section: string | null;
  onSectionChange: (section: string | null) => void;
  listings: {id: string; name: string; location: string}[];
  onCreateListing: (name: string, location: string, rent: number) => void;
  onSignOut: () => void;
  comparisonIds?: string[];
  onComparisonChange?: Dispatch<SetStateAction<string[]>>;
};
const sections = [
  ['Listings', Building2], ['Messages', MessageSquare], ['Viewings', CalendarDays],
  ['Leases', FileText], ['Maintenance', Wrench], ['Documents', FileText],
  ['Payments', Wallet], ['Verification', ShieldCheck], ['Team', Users], ['Account', UserRound],
] as const;
const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const button = 'min-h-11 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white';
const secondary = 'min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800';
const input = 'mt-2 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900';
const initialTickets = [{id:1,title:'Kitchen tap needs repair',unit:'ELH-A02',priority:'Normal',status:'Open'}, {id:2,title:'Inspect air conditioning',unit:'CS-101',priority:'High',status:'In progress'}];

/** Every action below updates React state only; it cannot operate on a real account. */
export function DemoWorkflows({business,active,section,onSectionChange,listings,onCreateListing,onSignOut,comparisonIds,onComparisonChange}: Props) {
  const [notice,setNotice] = useState('');
  const [listingName,setListingName] = useState('');
  const [listingLocation,setListingLocation] = useState('');
  const [rent,setRent] = useState('4500');
  const [messages,setMessages] = useState([{from:'Ama',text:'Hello, may I arrange a viewing for the two-bedroom apartment?'},{from:'You',text:'Of course. What time works for you?'}]);
  const [reply,setReply] = useState('');
  const [blocked,setBlocked] = useState(false);
  const [report,setReport] = useState(false);
  const [reported,setReported] = useState(false);
  const [viewingTime,setViewingTime] = useState('');
  const [viewings,setViewings] = useState([{property:'East Legon Hills',time:'Friday, 2:00 PM',status:'Requested'}]);
  const [lease,setLease] = useState('Draft');
  const [leaseOpen,setLeaseOpen] = useState(false);
  const [tickets,setTickets] = useState(initialTickets);
  const [ticketTitle,setTicketTitle] = useState('');
  const [ticketPriority,setTicketPriority] = useState('Normal');
  const [document,setDocument] = useState<string | null>(null);
  const [paymentReview,setPaymentReview] = useState(false);
  const [paymentComplete,setPaymentComplete] = useState(false);
  const [verification,setVerification] = useState('Not started');
  const [sampleDocument,setSampleDocument] = useState(false);
  const [role,setRole] = useState('Leasing agent');
  const [inviteEmail,setInviteEmail] = useState('');
  const [invite,setInvite] = useState('');
  const [deleteConfirm,setDeleteConfirm] = useState(false);
  const [deleteText,setDeleteText] = useState('');
  const open = (next: string | null) => {onSectionChange(next);setNotice('');setDocument(null);setDeleteConfirm(false);};
  return <div className="space-y-4" hidden={!active}>
    {section && <button onClick={() => open(null)} className="flex min-h-11 items-center gap-2 text-sm"><ArrowLeft size={17}/>All features</button>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
    {!section && <div className="grid grid-cols-2 gap-3">{[...sections.filter(([name]) => business || !['Listings','Team'].includes(name)), ...(!business ? CONSUMER_DEMO_SECTIONS : [])].map(([name,Icon]) => <button key={name} onClick={() => open(name)} className={`${card} flex min-h-28 flex-col items-start gap-3 text-left`}><Icon size={23} className="text-emerald-700"/><span className="font-semibold">{name}</span></button>)}</div>}
    {!business && <ConsumerDemoFeatures section={section} comparisonIds={comparisonIds} onComparisonChange={onComparisonChange}/>}
    {section === 'Listings' && <>
      <form className={`${card} space-y-4`} onSubmit={event => {event.preventDefault();const amount=Number(rent);if(!listingName.trim() || !listingLocation.trim() || !Number.isFinite(amount) || amount<=0)return;onCreateListing(listingName.trim(),listingLocation.trim(),amount);setListingName('');setListingLocation('');setNotice('Draft added to this preview. It is not published to the marketplace.');}}>
        <h2 style={{color:'#0f172a'}} className="text-lg font-semibold">Create a listing</h2>
        <label className="block text-sm">Property name<input required value={listingName} onChange={e=>setListingName(e.target.value)} className={input}/></label>
        <label className="block text-sm">Location<input required value={listingLocation} onChange={e=>setListingLocation(e.target.value)} className={input}/></label>
        <label className="block text-sm">Monthly rent (GHS)<input type="number" min="1" required value={rent} onChange={e=>setRent(e.target.value)} className={input}/></label>
        <button className={button}>Save draft listing</button>
      </form>
      {listings.map(item=><article key={item.id} className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">{item.name}</h2><p className="mt-2 text-sm text-slate-500">{item.location}</p><span className="mt-3 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs">{item.id.startsWith('preview-')?'Draft':'Private listing'}</span></article>)}
    </>}
    {section === 'Messages' && <>
      <div className={card}><div className="flex items-center justify-between gap-2"><h2 style={{color:'#0f172a'}} className="font-semibold">Ama · East Legon Hills</h2><span className="text-xs text-slate-500">{blocked?'Blocked':'Viewing enquiry'}</span></div>
        <div className="my-5 space-y-3">{messages.map((message,index)=><div key={index} className={`rounded-xl p-3 text-sm ${message.from==='You'?'ml-5 bg-emerald-50':'mr-5 bg-slate-100'}`}><p className="mb-1 text-xs font-semibold">{message.from}</p><p className="break-words">{message.text}</p></div>)}</div>
        {!blocked && <form className="space-y-3" onSubmit={e=>{e.preventDefault();if(!reply.trim())return;setMessages([...messages,{from:'You',text:reply.trim()}]);setReply('');setNotice('Reply added to the sample conversation. No message was sent.');}}><label className="block text-sm">Reply<textarea className={input} value={reply} onChange={e=>setReply(e.target.value)} required maxLength={2000}/></label><button className={button}>Send reply</button></form>}
        <div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={()=>setReport(true)}>Report conversation</button><button className={secondary} onClick={()=>{setBlocked(!blocked);setNotice(blocked?'Sample contact unblocked.':'Sample contact blocked in this preview.');}}>{blocked?'Unblock contact':'Block contact'}</button></div>
        {reported && <p className="mt-3 text-sm text-slate-500">Report recorded in this preview.</p>}
      </div>
      {report && <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();setReported(true);setReport(false);setNotice('Sample report recorded. No moderation request was sent.');}}><h2 style={{color:'#0f172a'}} className="font-semibold">Report conversation</h2><label className="block text-sm">Reason<select className={input}><option>Spam</option><option>Harassment</option><option>Misleading information</option></select></label><p className="text-xs text-slate-500">This is a local demonstration of reporting.</p><button className={button}>Submit sample report</button></form>}
    </>}
    {section === 'Viewings' && <>
      {viewings.map((v,index)=><div key={index} className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">{v.property}</h2><p className="mt-2 text-sm">{v.time}</p><p className="mt-2 text-xs text-emerald-700">{v.status}</p>{v.status==='Requested' && <button className={`${secondary} mt-4`} onClick={()=>{setViewings(viewings.map((item,i)=>i===index?{...item,status:'Confirmed'}:item));setNotice('Sample viewing confirmed. No appointment notification was sent.');}}>Confirm viewing</button>}</div>)}
      <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();if(!viewingTime)return;setViewings([...viewings,{property:'Cantonments Signature Enclaves',time:new Date(viewingTime).toLocaleString(),status:'Requested'}]);setNotice('Viewing added to this preview only.');}}><h2 style={{color:'#0f172a'}} className="font-semibold">Schedule a viewing</h2><label className="block text-sm">Date and time<input type="datetime-local" required className={input} value={viewingTime} onChange={e=>setViewingTime(e.target.value)}/></label><button className={button}>Schedule viewing</button></form>
    </>}
    {section === 'Leases' && <div className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">ELH-A03 · Residential lease</h2><p className="mt-2 text-sm text-slate-500">Resident: Emmanuel Boateng · GH₵ 5,500/month</p><span className="mt-3 inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800">{lease}</span><div className="mt-4 flex flex-wrap gap-2"><button className={secondary} onClick={()=>setLeaseOpen(!leaseOpen)}>{leaseOpen?'Close lease':'Review lease'}</button><button className={button} onClick={()=>{setLease('Ready for review');setNotice('Sample lease marked ready. No contract was sent or signed.');}}>Mark ready for review</button></div>{leaseOpen && <article className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm"><h3 className="font-semibold" style={{color:'#0f172a'}}>Illustrative lease summary</h3><p>Premises: Unit ELH-A03, East Legon Hills.</p><p>Term: 12 months. Monthly rent: GH₵ 5,500.</p><p>Maintenance requests are submitted through the resident portal. Utilities are billed separately.</p><p className="text-slate-500">Fictional document for exploration; not a legal agreement.</p></article>}</div>}
    {section === 'Maintenance' && <>
      <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();if(!ticketTitle.trim())return;setTickets([...tickets,{id:Date.now(),title:ticketTitle.trim(),unit:'ELH-A03',priority:ticketPriority,status:'Open'}]);setTicketTitle('');setNotice('Sample maintenance request created. No contractor was contacted.');}}><h2 style={{color:'#0f172a'}} className="font-semibold">New maintenance request</h2><label className="block text-sm">Issue<input required className={input} value={ticketTitle} onChange={e=>setTicketTitle(e.target.value)}/></label><label className="block text-sm">Priority<select className={input} value={ticketPriority} onChange={e=>setTicketPriority(e.target.value)}><option>Normal</option><option>High</option></select></label><button className={button}>Create request</button></form>
      {tickets.map(t=><div key={t.id} className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">{t.title}</h2><p className="mt-2 text-sm text-slate-500">{t.unit} · {t.priority} priority</p><label className="mt-3 block text-sm">Request status<select aria-label={`Status for ${t.title}`} className={input} value={t.status} onChange={e=>setTickets(tickets.map(item=>item.id===t.id?{...item,status:e.target.value}:item))}><option>Open</option><option>In progress</option><option>Resolved</option></select></label></div>)}
    </>}
    {section === 'Documents' && <>
      {['Lease summary · ELH-A03','Property handover checklist','Monthly portfolio statement'].map(name=><button key={name} className={`${card} flex w-full items-center justify-between gap-3 text-left`} onClick={()=>setDocument(name)}><span className="font-medium">{name}</span><FileText size={20} className="shrink-0 text-emerald-700"/></button>)}
      {document && <article className={`${card} space-y-3`}><h2 style={{color:'#0f172a'}} className="font-semibold">{document}</h2><p className="text-xs uppercase tracking-wide text-slate-500">Sample document</p><p className="text-sm">Property: East Legon Hills · Unit ELH-A03</p><p className="text-sm">Prepared for App Review. This illustrative record contains no signatures, identity documents, or binding terms.</p><p className="text-sm">Checklist: inspect keys, record meter readings, confirm inventory, and note any maintenance items.</p><button className={secondary} onClick={()=>setDocument(null)}>Close document</button></article>}
    </>}
    {section === 'Payments' && <div className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">Rent invoice · ELH-A03</h2><p className="mt-2 text-sm text-slate-500">Emmanuel Boateng · Monthly rent</p><p className="mt-5 text-3xl font-semibold">GH₵ 5,500</p><p className="mt-2 text-sm text-emerald-700">{paymentComplete?'Sample receipt created':'Outstanding'}</p><p className="mt-4 text-sm text-slate-500">Simulation only. No payment provider or bank is connected.</p>{!paymentComplete && <button className={`${button} mt-4`} onClick={()=>setPaymentReview(true)}>Preview payment</button>}{paymentReview && !paymentComplete && <div className="mt-5 space-y-3 border-t border-slate-100 pt-4"><h3 style={{color:'#0f172a'}} className="font-semibold">Payment summary</h3><p className="text-sm">Amount GH₵ 5,500 · Fees GH₵ 0</p><p className="text-sm">No money will be charged or transferred.</p><button className={button} onClick={()=>{setPaymentComplete(true);setPaymentReview(false);setNotice('Sample receipt created. No payment was made.');}}>Simulate payment</button></div>}{paymentComplete && <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">Receipt PREVIEW-001 · GH₵ 5,500 · Not proof of payment.</div>}</div>}
    {section === 'Verification' && <div className={`${card} space-y-4`}><h2 style={{color:'#0f172a'}} className="font-semibold">Identity & property verification</h2><p className="text-sm text-slate-500">Explore the review steps with a supplied sample. Do not enter a real identity number or upload personal documents here.</p><p className="text-sm">Status: <strong>{verification}</strong></p><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={sampleDocument} onChange={e=>setSampleDocument(e.target.checked)} className="h-5 w-5 accent-emerald-700"/>Use supplied sample document</label><button disabled={!sampleDocument} className={`${button} disabled:opacity-40`} onClick={()=>{setVerification('Sample review complete');setNotice('Verification steps demonstrated. No identity was checked or certified.');}}>Run sample review</button></div>}
    {section === 'Team' && <>
      <div className={card}><h2 style={{color:'#0f172a'}} className="font-semibold">Workspace members</h2><p className="mt-3 text-sm">App Review · Workspace owner</p><label className="mt-5 block text-sm">Ama Mensah · Role<select className={input} value={role} onChange={e=>{setRole(e.target.value);setNotice('Sample member role changed in this preview. Real permissions are unchanged.');}}><option>Leasing agent</option><option>Property manager</option><option>Viewer</option></select></label></div>
      <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();setInvite(inviteEmail);setNotice('Invitation preview created. No email was sent.');}}><label className="block text-sm">Invite email<input type="email" required className={input} value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)}/></label><button className={button}>Preview invitation</button>{invite && <p className="break-words text-sm">Pending sample invitation: {invite}</p>}</form>
    </>}
    {section === 'Account' && <div className={`${card} space-y-4`}><h2 style={{color:'#0f172a'}} className="font-semibold">Account management</h2><p className="text-sm text-slate-500">This is a local sample account. Ending the preview clears session changes and returns to sign-in. It does not delete a real account.</p><button className={secondary} onClick={onSignOut}>Sign out</button><button className="block min-h-11 text-sm font-semibold text-red-700 underline" onClick={()=>setDeleteConfirm(true)}>Preview account deletion</button>{deleteConfirm && <form className="space-y-4 border-t border-slate-100 pt-4" onSubmit={e=>{e.preventDefault();if(deleteText==='DELETE')onSignOut();}}><h3 style={{color:'#0f172a'}} className="font-semibold">End and clear this preview?</h3><p className="text-sm">Only local sample changes will be discarded. No real account or records are deleted.</p><label className="block text-sm">Type DELETE to confirm<input required pattern="DELETE" className={input} value={deleteText} onChange={e=>setDeleteText(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button className="min-h-11 rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white">Clear preview and sign out</button><button type="button" className={secondary} onClick={()=>setDeleteConfirm(false)}>Cancel</button></div></form>}</div>}
  </div>;
}

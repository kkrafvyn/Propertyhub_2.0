import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Bell, CalendarDays, ClipboardList, CreditCard, GitCompareArrows, History, Home, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { CONSUMER_SAMPLE_LISTINGS } from '../../../lib/consumer-sample-catalog';
import { mapListingToCard } from '../../components/baytmiftah/listing-mappers';

export const CONSUMER_DEMO_SECTIONS = [
  ['Trips', CalendarDays], ['Reservations', CalendarDays], ['Offers & applications', ClipboardList],
  ['Wallet', CreditCard], ['Transactions', History], ['Notifications', Bell],
  ['Compare homes', GitCompareArrows], ['Mortgage', Home], ['Insurance', ShieldCheck],
  ['Services', Wrench], ['Copilot', Sparkles],
] as const;
const card = 'rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm';
const input = 'mt-2 min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900';
const button = 'min-h-11 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white';
const secondary = 'min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900';

/** Sample account workflows only: no service calls, charges, or external requests. */
export function ConsumerDemoFeatures({ section, comparisonIds, onComparisonChange }: { section: string | null; comparisonIds?: string[]; onComparisonChange?: Dispatch<SetStateAction<string[]>> }) {
  const [reservation, setReservation] = useState('Confirmed');
  const [offer, setOffer] = useState('');
  const [offerHome, setOfferHome] = useState('sample-home-4');
  const [offers, setOffers] = useState([{home:'Airport Hills Family Residence',amount:2600000,status:'Under review'}]);
  const [read, setRead] = useState(false);
  const [notice, setNotice] = useState('');
  const [localCompare, setLocalCompare] = useState(['sample-home-1','sample-home-2']);
  const compare = comparisonIds ?? localCompare;
  const setCompare = onComparisonChange ?? setLocalCompare;
  const [price, setPrice] = useState('950000');
  const [deposit, setDeposit] = useState('190000');
  const [request, setRequest] = useState('');
  const [assistant, setAssistant] = useState('');
  useEffect(()=>{setNotice('');setRequest('');},[section]);
  if (!CONSUMER_DEMO_SECTIONS.some(([name]) => name === section)) return null;
  return <div className="space-y-4">
    <p className="text-xs text-slate-500">Sample account · Changes stay in this preview.</p>
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
    {section === 'Trips' && <article className={card}><h2 className="font-semibold">Labone Weekend Retreat</h2><p className="mt-2 text-sm">Sample weekend stay · 2 guests · 2 nights</p><p className="mt-3 text-sm">Arrival after 3 PM · Departure before 11 AM</p><p className="mt-3 text-sm">Packing checklist: booking details, travel documents, and host arrival instructions.</p><button className={`${secondary} mt-4`} onClick={()=>setNotice('Arrival instructions opened for this fictional stay. No host was contacted.')}>View arrival instructions</button></article>}
    {section === 'Reservations' && <article className={card}><h2 className="font-semibold">Reservation PREVIEW-001</h2><p className="mt-2 text-sm">Labone Weekend Retreat · GH₵ 1,700</p><p className="mt-3 text-sm">Status: <strong>{reservation}</strong></p>{reservation!=='Cancelled' && <button className={`${secondary} mt-4`} onClick={()=>{setReservation('Cancelled');setNotice('Sample reservation cancelled. No real booking or refund was changed.');}}>Cancel sample reservation</button>}</article>}
    {section === 'Offers & applications' && <>
      <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();const amount=Number(offer);if(!Number.isFinite(amount)||amount<=0)return;setOffers(items=>[...items,{home:CONSUMER_SAMPLE_LISTINGS.find(row=>row.id===offerHome)?.property.address || 'Sample home',amount,status:'Submitted in preview'}]);setOffer('');setNotice('Sample offer added. No seller, agent, or lender was contacted.');}}>
        <h2 className="font-semibold">Make a sample offer</h2><label className="block text-sm">Property<select className={input} value={offerHome} onChange={e=>setOfferHome(e.target.value)}>{CONSUMER_SAMPLE_LISTINGS.filter(row=>row.listing_type==='sale').map(row=><option key={row.id} value={row.id}>{row.property.address}</option>)}</select></label>
        <label className="block text-sm">Offer amount (GHS)<input className={input} type="number" min="1" required value={offer} onChange={e=>setOffer(e.target.value)}/></label><button className={button}>Submit sample offer</button>
      </form>{offers.map((item,i)=><article key={i} className={card}><h2 className="font-semibold">{item.home}</h2><p className="mt-2">GH₵ {item.amount.toLocaleString()}</p><p className="mt-2 text-sm text-slate-500">{item.status}</p></article>)}
    </>}
    {section === 'Wallet' && <article className={card}><h2 className="font-semibold">Sample wallet</h2><p className="mt-4 text-3xl font-semibold">GH₵ 2,500</p><p className="mt-3 text-sm text-slate-500">Illustrative balance only. Funds cannot be added, withdrawn, or transferred.</p><button className={`${secondary} mt-4`} onClick={()=>setNotice('Sample wallet activity: rent credit GH₵ 2,500. No bank or payment provider is connected.')}>View wallet activity</button></article>}
    {section === 'Transactions' && [['PREVIEW-RENT-001','Rent payment','GH₵ 5,500'],['PREVIEW-STAY-002','Stay reservation','GH₵ 1,700']].map(([id,title,total])=><article key={id} className={card}><h2 className="font-semibold">{title}</h2><p className="mt-2">{total}</p><p className="mt-2 text-xs text-slate-500">{id} · Fictional history, not proof of payment</p></article>)}
    {section === 'Notifications' && <><button className={secondary} onClick={()=>setRead(true)}>Mark all as read</button>{['Viewing request received','Lease summary ready','Maintenance update'].map(title=><article key={title} className={card}><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm text-slate-500">{read?'Read':'Unread'} · Sample notification</p></article>)}</>}
    {section === 'Compare homes' && <><p className="text-sm">Choose up to three sample homes.</p><div className={card}>{CONSUMER_SAMPLE_LISTINGS.map(row=><label key={row.id} className="flex min-h-11 items-center gap-3 py-2 text-sm"><input type="checkbox" className="h-5 w-5 shrink-0" checked={compare.includes(row.id)} disabled={!compare.includes(row.id)&&compare.length>=3} onChange={()=>setCompare(items=>items.includes(row.id)?items.filter(id=>id!==row.id):[...items,row.id])}/>{row.property.address}</label>)}</div><div className="grid gap-3 sm:grid-cols-3">{CONSUMER_SAMPLE_LISTINGS.filter(row=>compare.includes(row.id)).map(row=><article key={row.id} className={card}><h2 className="font-semibold">{row.property.address}</h2><p className="mt-3">{mapListingToCard(row).priceLabel}</p><p className="mt-2 text-sm">{row.property.bedrooms} beds · {row.property.bathrooms} baths</p><p className="mt-2 text-sm">{row.property.city}</p></article>)}</div></>}
    {section === 'Mortgage' && <div className={`${card} space-y-4`}><h2 className="font-semibold">Purchase planning</h2><label className="block text-sm">Property price (GHS)<input className={input} type="number" min="0" value={price} onChange={e=>setPrice(e.target.value)}/></label><label className="block text-sm">Deposit (GHS)<input className={input} type="number" min="0" value={deposit} onChange={e=>setDeposit(e.target.value)}/></label><p className="text-sm">Remaining purchase amount: <strong>GH₵ {Math.max(0,(Number(price)||0)-(Number(deposit)||0)).toLocaleString()}</strong></p><p className="text-xs text-slate-500">Arithmetic preview only. No interest rate, lender quote, eligibility assessment, or application is provided.</p></div>}
    {(section==='Insurance'||section==='Services') && <form className={`${card} space-y-4`} onSubmit={e=>{e.preventDefault();setNotice('Request saved in this preview. No provider was contacted.');}}><h2 className="font-semibold">{section==='Insurance'?'Home protection enquiry':'Home services enquiry'}</h2><label className="block text-sm">Service<select className={input}><option>{section==='Insurance'?'Home contents cover':'Plumbing'}</option><option>{section==='Insurance'?'Building cover':'Electrical repair'}</option><option>{section==='Insurance'?'Rental protection':'Cleaning'}</option></select></label><label className="block text-sm">Request details<textarea required className={input} value={request} onChange={e=>setRequest(e.target.value)}/></label><button className={button}>Save sample request</button><p className="text-xs text-slate-500">No insurance product is quoted or sold in this preview.</p></form>}
    {section==='Copilot' && <div className={`${card} space-y-4`}><h2 className="font-semibold">Search assistant preview</h2><p className="text-sm text-slate-500">Choose a supplied example. These are prepared sample suggestions; no AI service is contacted.</p><button className={secondary} onClick={()=>setAssistant('Explore → Rent → Apartments → maximum GH₵ 6,000. East Legon Garden Apartment and Asokwa City Apartment are sample matches.')}>Find a rental under GH₵ 6,000</button><button className={secondary} onClick={()=>setAssistant('More → Viewings lets you add a local sample viewing. Real appointments require a connected account and confirmation from the agent.')}>Help me arrange a viewing</button>{assistant&&<p role="status" className="rounded-xl bg-slate-100 p-4 text-sm">{assistant}</p>}</div>}
  </div>;
}

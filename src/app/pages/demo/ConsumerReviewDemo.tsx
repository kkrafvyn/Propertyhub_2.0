import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Building2, Compass, Heart, Home, LogOut, Map, MessageSquare, MoreHorizontal, Search, Settings, SlidersHorizontal, UserRound } from 'lucide-react';
import { CONSUMER_SAMPLE_LISTINGS } from '../../../lib/consumer-sample-catalog';
import { propertyMatchesGhanaRegion } from '../../../lib/ghana-regions';
import { withinSearchBounds, type SearchBounds } from '../../../lib/consumer-discovery';
import { mapListingToCard } from '../../components/baytmiftah/listing-mappers';
import { ListingCard } from '../../components/baytmiftah/ListingCard';
import { SearchFiltersPanel, type SearchFilters } from '../../components/baytmiftah/SearchFiltersPanel';
import { FullScreenPropertyMap } from '../../components/consumer/FullScreenPropertyMap';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../../components/ui/sheet';
import { DemoWorkflows } from './DemoWorkflows';
import '../../../styles/marketplace-editorial.css';

const initialFilters = (): SearchFilters => ({priceMin:'',priceMax:'',bedrooms:'',bathrooms:'',propertyType:'all',listingType:'rental',agency:'',region:'all',sort:'newest',verifiedOnly:false,featuredOnly:false,amenities:[]});
const tabs = [['Discover',Home],['Explore',Compass],['Saved',Heart],['Enquiries',MessageSquare],['More',MoreHorizontal]] as const;
const card = 'rounded-2xl border border-slate-200 bg-white p-5 text-slate-900';
const button = 'min-h-11 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white';
const secondary = 'min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900';
const homeSummaries = CONSUMER_SAMPLE_LISTINGS.map(row=>({id:row.id,name:row.property.address || 'Sample home',location:[row.property.neighborhood,row.property.city].filter(Boolean).join(', ')}));

/** A self-contained public preview. No authentication session or production writes. */
export function ConsumerReviewDemo() {
  const navigate = useNavigate();
  const [tab,setTab] = useState('Discover');
  const [section,setSection] = useState<string|null>(null);
  const [account,setAccount] = useState(false);
  const [accountView,setAccountView] = useState<string|null>(null);
  const [selected,setSelected] = useState<string|null>(null);
  const [saved,setSaved] = useState<string[]>([]);
  const [compared,setCompared] = useState<string[]>([]);
  const [search,setSearch] = useState('');
  const [filters,setFilters] = useState(initialFilters);
  const [draft,setDraft] = useState(initialFilters);
  const [showFilters,setShowFilters] = useState(false);
  const [showMap,setShowMap] = useState(false);
  const [bounds,setBounds] = useState<SearchBounds>();
  const [notifications,setNotifications] = useState(true);
  const [notice,setNotice] = useState('');
  const [enquiries,setEnquiries] = useState([{home:'East Legon Garden Apartment',message:'Could I arrange a viewing this Friday?',status:'Viewing requested'}]);
  const home = CONSUMER_SAMPLE_LISTINGS.find(row=>row.id===selected);
  const browse = ['Discover','Explore','Saved'].includes(tab);
  const visible = useMemo(()=>{
    let rows = CONSUMER_SAMPLE_LISTINGS.filter(row=>{
      const p=row.property;
      if(tab==='Saved') return saved.includes(row.id);
      if(filters.listingType && row.listing_type!==filters.listingType)return false;
      if(filters.propertyType!=='all' && p.category!==filters.propertyType)return false;
      if(search && !`${p.address} ${p.neighborhood} ${p.city} ${p.region}`.toLowerCase().includes(search.trim().toLowerCase()))return false;
      if(filters.priceMin && Number(row.price)<Number(filters.priceMin))return false;
      if(filters.priceMax && Number(row.price)>Number(filters.priceMax))return false;
      if(filters.bedrooms && (p.bedrooms||0)<parseInt(filters.bedrooms))return false;
      if(filters.bathrooms && (p.bathrooms||0)<parseInt(filters.bathrooms))return false;
      if(filters.region!=='all'&&!propertyMatchesGhanaRegion(p.region,p.city,p.address,filters.region))return false;
      if(filters.verifiedOnly && !row.organization.verified)return false;
      if(filters.featuredOnly&&!row.featured)return false;
      if(!filters.amenities.every(value=>p.amenities?.includes(value)))return false;
      return !bounds || withinSearchBounds(p.latitude,p.longitude,bounds);
    });
    if(filters.sort==='price_asc')rows=[...rows].sort((a,b)=>Number(a.price)-Number(b.price));
    if(filters.sort==='price_desc')rows=[...rows].sort((a,b)=>Number(b.price)-Number(a.price));
    if(filters.sort==='featured')rows=[...rows].sort((a,b)=>Number(b.featured)-Number(a.featured));
    return rows;
  },[tab,saved,search,filters,bounds]);
  const toggleSave=(id:string)=>setSaved(items=>items.includes(id)?items.filter(value=>value!==id):[...items,id]);
  const toggleCompare=(id:string)=>{
    if(compared.includes(id))setCompared(items=>items.filter(value=>value!==id));
    else if(compared.length<3)setCompared(items=>[...items,id]);
    else {setNotice('Compare up to three homes. Remove one selection before adding another.');return;}
    setNotice('Compare selection updated locally. Open More → Compare homes to view your selection.');
  };
  const openTab=(name:string)=>{setTab(name);setSelected(null);setAccountView(null);setAccount(false);setNotice('');setSection(null);window.scrollTo(0,0);};
  const apply=()=>{
    const min=draft.priceMin===''?0:Number(draft.priceMin), max=draft.priceMax===''?Infinity:Number(draft.priceMax);
    if(!Number.isFinite(min)||min<0||Number.isNaN(max)||max<min){setNotice('Enter a valid price range; maximum must be at least the minimum.');return;}
    setFilters({...draft});setShowFilters(false);setNotice('');
  };
  return <main className="consumer-review-demo min-h-[100dvh] overflow-x-hidden bg-slate-50 text-slate-900" style={{paddingTop:'env(safe-area-inset-top)',paddingBottom:'calc(100px + env(safe-area-inset-bottom))'}}>
    <header className="relative flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3"><span className="text-base font-semibold">BaytMiftah</span><button className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100" aria-label="Account menu" aria-expanded={account} onClick={()=>setAccount(!account)}><UserRound size={21}/></button>
      {account&&<div className="absolute right-5 top-full z-30 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg" role="group" aria-label="Account actions">{[['Profile',UserRound],['Settings',Settings]].map(([name,Icon])=>{const LabelIcon=Icon as typeof UserRound;return <button key={String(name)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm" onClick={()=>{setAccountView(String(name));setAccount(false);setSelected(null);}}><LabelIcon size={17}/>{String(name)}</button>;})}<button className="flex min-h-11 w-full items-center gap-3 px-3 py-3 text-sm text-red-700" onClick={()=>navigate('/login')}><LogOut size={17}/>Sign out</button></div>}
    </header>
    <section className="mx-auto max-w-3xl space-y-5 p-5">
      <div><p className="text-sm text-slate-500">Find your next home</p><h1 className="mt-1 text-3xl font-semibold">{accountView || (home ? home.property.address : tab==='More' ? section || 'More' : tab)}</h1></div>
      {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
      {accountView ? <><button className={secondary} onClick={()=>setAccountView(null)}>Back to {tab}</button><div className={`${card} space-y-4`}><h2 className="font-semibold">{accountView==='Profile'?'App Review':'App preferences'}</h2><p className="text-sm">demo@baytmiftah.com</p>{accountView==='Profile'?<p className="text-sm text-slate-500">Local sample account. Properties, people, balances, and workflows are fictional. Actions do not change a real account.</p>:<><label className="flex min-h-11 items-center justify-between gap-3 text-sm">Notification preview<input type="checkbox" checked={notifications} onChange={e=>setNotifications(e.target.checked)} className="h-5 w-5"/></label><p className="text-sm">Currency: Ghana cedi (GHS)</p><button className={secondary} onClick={()=>{setAccountView(null);setTab('More');setSection('Account');}}>Manage account</button></>}<button className={button} onClick={()=>navigate('/login')}>Sign out</button></div></>
      : home ? <><button className={`${secondary} inline-flex items-center gap-2`} onClick={()=>setSelected(null)}><ArrowLeft size={17}/>Back to homes</button><img src={home.property.media[0]?.public_url || ''} alt="Illustrative sample home" className="aspect-[4/3] w-full rounded-2xl object-cover"/><div className={`${card} space-y-3`}><p className="text-2xl font-semibold">{mapListingToCard(home).priceLabel}</p><p className="text-sm text-slate-500">{mapListingToCard(home).location}</p><p className="text-sm">{home.property.bedrooms} bedrooms · {home.property.bathrooms} bathrooms · {home.property.square_meters} m²</p><p className="text-sm">{home.property.description}</p><div className="flex flex-wrap gap-2">{home.property.amenities?.map(item=><span key={item} className="rounded-full bg-slate-100 px-3 py-2 text-xs">{item}</span>)}</div><div className="flex flex-wrap gap-2"><button className={secondary} onClick={()=>toggleSave(home.id)}>{saved.includes(home.id)?'Remove from saved':'Save property'}</button><button className={button} onClick={()=>{setEnquiries(items=>[...items,{home:home.property.address||'Sample home',message:'I would like to arrange a viewing.',status:'New'}]);setNotice('Viewing enquiry saved locally. No message was sent.');}}>Try a viewing enquiry</button></div></div></>
      : <>
        {browse&&<><p className="text-xs text-slate-500">Sample homes · Fictional listings and illustrative photos · Prices in GHS</p>{tab!=='Saved'&&<><label className="block text-sm font-medium">Search homes<div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3"><Search size={18} className="shrink-0 text-slate-500"/><input aria-label="Search homes" type="search" placeholder="Area or property name" className="min-h-12 w-full min-w-0 bg-transparent text-base outline-none" value={search} onChange={e=>setSearch(e.target.value)}/></div></label><div className="grid grid-cols-4 gap-2">{[['rental','Rent'],['sale','Buy'],['lease','Lease'],['short_stay','Stay']].map(([value,label])=><button key={value} aria-pressed={filters.listingType===value} className={`min-h-11 rounded-xl text-sm font-semibold ${filters.listingType===value?'bg-slate-900 text-white':'border border-slate-300 bg-white'}`} onClick={()=>{setFilters({...filters,listingType:value});setSelected(null);}}>{label}</button>)}</div><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{visible.length} homes</p><div className="flex gap-2"><button className={`${secondary} inline-flex items-center gap-2`} onClick={()=>{setDraft({...filters});setShowFilters(true);setNotice('');}}><SlidersHorizontal size={17}/>Filters</button><button className={`${secondary} inline-flex items-center gap-2`} onClick={()=>setShowMap(true)}><Map size={17}/>Map</button></div></div></>}
          {visible.length===0&&<div className={card}><p>{tab==='Saved'?'No saved homes yet. Save a property from Discover or Explore.':'No homes match these filters.'}</p>{tab!=='Saved'&&<button className={`${secondary} mt-4`} onClick={()=>{setFilters(initialFilters());setSearch('');setBounds(undefined);}}>Clear filters</button>}</div>}
          <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">{visible.map(row=><ListingCard key={row.id} listing={mapListingToCard(row)} onOpen={setSelected} saved={saved.includes(row.id)} onToggleSave={toggleSave} compared={compared.includes(row.id)} onToggleCompare={toggleCompare}/>)}</div>
        </>}
        {tab==='Enquiries'&&enquiries.map((item,index)=><article key={index} className={`${card} space-y-3`}><h2 className="font-semibold">{item.home}</h2><p className="text-sm">{item.message}</p><p className="text-xs text-emerald-700">{item.status}</p><button className={secondary} onClick={()=>{setTab('More');setSection('Messages');}}>Open conversation</button></article>)}
      </>}
      <DemoWorkflows comparisonIds={compared} onComparisonChange={setCompared} business={false} active={tab==='More'&&!accountView&&!home} section={section} onSectionChange={setSection} listings={homeSummaries} onCreateListing={()=>{}} onSignOut={()=>navigate('/login')}/>
    </section>
    <nav aria-label="Demo navigation" className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slate-200 bg-white px-2 pt-2" style={{paddingBottom:'max(14px, env(safe-area-inset-bottom))'}}>{tabs.map(([name,Icon])=><button key={name} className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] ${tab===name?'bg-emerald-50 font-semibold text-emerald-800':'text-slate-500'}`} onClick={()=>openTab(name)}><Icon size={21}/>{name}</button>)}</nav>
    <Sheet open={showFilters} onOpenChange={setShowFilters}><SheetContent side="bottom" className="marketplace-filter-sheet consumer-review-demo w-full gap-0 p-0"><SheetTitle className="sr-only">Filters</SheetTitle><SheetDescription className="sr-only">Filter the local sample catalogue.</SheetDescription><SearchFiltersPanel filters={draft} setFilters={setDraft} onApply={apply} onClear={()=>setDraft(initialFilters())} onClose={()=>setShowFilters(false)}/>{notice&&<p role="alert" className="bg-white px-5 pb-2 text-sm text-red-700">{notice}</p>}</SheetContent></Sheet>
    {showMap&&<FullScreenPropertyMap onListingOpen={id=>{setSelected(id);setShowMap(false);}} listings={visible} loading={false} initialBounds={bounds} onClose={()=>setShowMap(false)} onSearchArea={value=>{setBounds(value);setShowMap(false);setTab('Explore');}}/>}
  </main>;
}

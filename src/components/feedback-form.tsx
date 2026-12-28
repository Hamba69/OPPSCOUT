"use client";
import { useEffect, useState } from "react";
import { LEGAL } from "@/config/legal";
import { deviceClass } from "@/lib/route-template";

/** The other way to reach the team, since each person can send this form once. Shows once an address is set. */
function EmailUs(): React.JSX.Element | null {
  return LEGAL.privacyEmail ? <p className="mt-3 text-sm text-navy">Need to tell us something else? Email <a className="font-semibold text-ink underline underline-offset-2" href={`mailto:${LEGAL.privacyEmail}`}>{LEGAL.privacyEmail}</a>.</p> : null;
}

/**
 * `initialState` comes from the server-rendered page, so the form shows immediately. Without it (or if the
 * server check failed) the form asks the API whether this visitor has already sent feedback.
 * Signed-in people are contacted on `accountEmail`, so they are not asked to type it.
 */
export function FeedbackForm({initialState,accountEmail}:{initialState?:"ready"|"already";accountEmail?:string|null}={}):React.JSX.Element {
  const [state,setState]=useState<"loading"|"ready"|"sent"|"already"|"unavailable">(initialState??"loading"),[message,setMessage]=useState(""),[contact,setContact]=useState(false),[rating,setRating]=useState(0),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{if(initialState)return;let active=true;void fetch("/api/v1/feedback",{cache:"no-store"}).then(async response=>{if(!response.ok)throw new Error();const data=await response.json();if(active)setState(data.submitted?"already":"ready");}).catch(()=>{if(active)setState("unavailable");});return()=>{active=false;};},[initialState]);
  async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setError("");if(!rating){setError("Choose a satisfaction rating.");return;}setBusy(true);const data=new FormData(event.currentTarget);try{const response=await fetch("/api/v1/feedback",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({category:data.get("category"),rating,message,contact,contactEmail:contact?accountEmail??String(data.get("contactEmail")??""):"",website:data.get("website"),deviceClass:deviceClass(innerWidth,navigator.userAgent)})});if(response.ok){setState("sent");return;}if(response.status===409){setState("already");return;}const body=await response.json().catch(()=>null) as {error?:{message?:string}}|null;setError(response.status===429?"Please try again later. This network has reached its feedback limit.":body?.error?.message??"We could not save your feedback. Your message is still here; please try again.");}catch{setError("We could not save your feedback. Please try again.");}finally{setBusy(false);}}
  if(state==="loading") return <p className="card" role="status">Loading feedback form…</p>;
  if(state==="unavailable") return <p className="card" role="alert">Feedback is unavailable right now. Please reload and try again later.</p>;
  if(state==="already"||state==="sent") return <section className="card"><h2 className="text-xl font-extrabold" role="status">{state==="already"?"You have already shared feedback. Thank you.":"Thank you for helping improve OppScout."}</h2><EmailUs /></section>;
  return <form className="card space-y-6" onSubmit={submit}>
    <fieldset><legend className="label">Category</legend><div className="flex flex-wrap gap-1.5">{[["idea","Idea"],["bug","Bug"],["matching_quality","Matching quality"],["speed","Speed"],["other","Other"]].map(([value,label])=><label key={value} className="chip cursor-pointer"><input type="radio" name="category" value={value} defaultChecked={value==="idea"} className="sr-only"/>{label}</label>)}</div></fieldset>
    <fieldset><legend className="label">How satisfied are you?</legend><div className="flex flex-wrap gap-2">{[1,2,3,4,5].map(n=><label key={n} className={`flex size-12 cursor-pointer items-center justify-center rounded-[14px] text-[15px] font-bold ${rating===n?"border-[1.5px] border-[#F5D76E] bg-[#FFF3C4]":"border border-white/90 bg-white/55 backdrop-blur-md"}`}><input type="radio" name="rating" value={n} checked={rating===n} onChange={()=>setRating(n)} className="sr-only peer"/><span className="rounded p-1 peer-focus-visible:ring-2 peer-focus-visible:ring-ink" aria-label={`${n} of 5${n===1?", very dissatisfied":n===5?", very satisfied":""}`}>{n}</span></label>)}</div><p className="mt-2 text-xs text-navy">1 — Very dissatisfied · 5 — Very satisfied</p></fieldset>
    <div><label htmlFor="feedback-message" className="label block">Your feedback</label><textarea id="feedback-message" className="field min-h-40" value={message} onChange={e=>setMessage(e.target.value)} required minLength={10} maxLength={2000} aria-describedby="feedback-count"/><span id="feedback-count" className="mt-1 block text-right text-xs text-navy">{message.length} / 2000 characters</span></div>
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={contact} onChange={e=>setContact(e.target.checked)} className="size-5"/>You may contact me about this</label>
    {contact&&!accountEmail&&<label className="block"><span className="label">Email address (optional)</span><input type="email" name="contactEmail" autoComplete="email" className="field" maxLength={254}/></label>}
    <div aria-hidden="true" className="absolute -left-[9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}<div className="flex justify-end"><button className="button w-full sm:w-auto" disabled={busy}>{busy?"Sending…":"Share feedback"}</button></div>
    <p className="text-xs leading-5 text-navy">The OppScout team reads submissions. We store your feedback, rating, device category, app version, and protected visitor and network identifiers to prevent repeated submissions. If signed in, your feedback is linked to your profile. An email address is stored only if you choose to be contacted. You can send this form once.</p><EmailUs />
  </form>;
}

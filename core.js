/* Shared state, formatting and rules of the workflow. */
import * as B from "./firebase.js";

export const S={me:null,reqs:[],fund:[],aa:{},used:{},settings:{company:"",prefix:"PCV-",days:5},types:null,counters:{},signups:[],roles:{},legacy:{},tab:"tasks",draft:{},month:"",all:false,filter:"all",limitDept:"",flash:"",files:[],group:"",shown:"",menuOpen:false};
export const DEPTS=["Accounting Department","Operations Department","Sales Department","Admin Department","HR Department","IT Department","Others"];
export const DEFAULT_TYPES=["Gas & Oil","Repair & Maintenance","Office Supplies","Meals & Representation","Transportation"];

export const $=s=>document.querySelector(s);
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const r2=n=>Math.round((+n||0)*100)/100;
export const peso=n=>"₱"+Number(n||0).toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2});
const ymd=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"});
export const dayPH=t=>ymd.format(new Date(t));
export const today=()=>dayPH(Date.now());
export const addDays=(d,n)=>{const x=new Date(d+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
export const when=t=>t?new Date(t).toLocaleString("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"}):"";
export const month=t=>dayPH(t).slice(0,7);
export const dkey=d=>(d||"").toLowerCase().replace(/[^a-z0-9]+/g,"_");
export const usedKey=dept=>{const [y,m]=today().split("-");return dkey(dept)+"_"+y+"_"+Number(m)};
export const same=n=>String(n||"").trim().toLowerCase().replace(/\s+/g," ");

export const isAdmin=()=>S.me.admin;
export const isAcc=()=>S.me.admin||S.me.role==="accounting";
export const isSup=()=>S.me.role==="supervisor";
export const types=()=>(S.types||DEFAULT_TYPES).filter(t=>t.toLowerCase()!=="others");
export const depts=()=>[...new Set([...DEPTS,S.me.dept,...S.reqs.map(r=>r.dept)].filter(Boolean))];
export const typeLabel=r=>r.finalType||(r.type==="Others"&&r.typeOther?"Others – "+r.typeOther:r.type||"");
export const released=r=>r.cashReceived||0;
export const isApproved=r=>["approved","released","liquidated","closed"].includes(r.status);
export const spentOf=r=>r2((r.items||[]).reduce((s,i)=>s+(+i.amt||0),0)); /* always from the receipt lines */

export const STATUS={pending:["Waiting for supervisor","w"],returned:["Returned for clarification","w"],approved:["Waiting for release","w"],released:["Cash released, not liquidated","w"],liquidated:["Liquidation for checking","w"],closed:["Closed",""],rejected:["Rejected","e"]};
export const STEPS=["Request","Approved","Released","Liquidated","Closed"];
export const stepOf=r=>({pending:1,returned:2,approved:2,released:3,liquidated:4,closed:5,rejected:1}[r.status]);
export const overdue=r=>r.status==="released"&&r.dueDate&&r.dueDate<today();
const mineOrDept=r=>r.createdBy===S.me.uid||(isSup()&&r.dept===S.me.dept);
export const waitingOn=r=>({pending:"Supervisor of "+r.dept+" or admin",returned:"Requester",approved:"Accounting",released:r.employee,liquidated:"Accounting"}[r.status]||"");
/* What the signed-in person has to do with a request, or "" if nothing. */
export function task(r){
  const own=r.createdBy===S.me.uid; /* nobody approves or verifies their own request */
  if(r.status==="pending"&&!own&&((isSup()&&r.dept===S.me.dept)||isAdmin()))return"approve";
  if(r.status==="returned"&&mineOrDept(r))return"resubmit";
  if(r.status==="approved"&&isAcc())return"release";
  if(r.status==="liquidated"&&isAcc()&&!own)return"verify";
  if(r.status==="released"&&(mineOrDept(r)||(isAcc()&&overdue(r))))return"liquidate";
  return"";
}
export const TASK={approve:"Approve",resubmit:"Reply & resubmit",release:"Release cash",verify:"Check & settle",liquidate:"Liquidate"};
export const tasks=()=>S.reqs.filter(task).sort((a,b)=>(overdue(b)-overdue(a))||((b.urgent?1:0)-(a.urgent?1:0))||(a.createdAt-b.createdAt));

export function fundCalc(){
  const ev=[];
  S.fund.forEach(f=>{if(f.type!=="count")ev.push({t:f.t,l:({opening:"Opening balance",replenish:"Money added",decrease:"Money removed"}[f.type]||"Entry")+(f.note?" – "+f.note:""),v:f.type==="decrease"?-f.amount:f.amount})});
  let out=0;
  S.reqs.forEach(r=>{if(r.releasedAt)ev.push({t:r.releasedAt,l:"Released "+r.voucherNo+" ("+r.employee+")",v:-r.cashReceived});
    if(r.settleType==="returned")ev.push({t:r.settledAt,l:"Excess returned "+r.voucherNo,v:r.settleAmount});
    if(r.settleType==="additional")ev.push({t:r.settledAt,l:"Additional cash "+r.voucherNo,v:-r.settleAmount});
    if(r.status==="released"||r.status==="liquidated")out+=r.cashReceived});
  ev.sort((a,b)=>a.t-b.t);let bal=0;ev.forEach(e=>{bal=r2(bal+e.v);e.b=bal});
  return{bal,out:r2(out),ev:ev.reverse(),started:S.fund.some(f=>f.type!=="count")};
}

export function toast(msg){const t=$("#toast");t.textContent=msg;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,5000)}
export const niceError=e=>e&&e.code==="permission-denied"?"The database did not allow this. Check your role and the Firestore rules.":(e&&e.message)||"Please try again.";
export function dialog(html){const d=$("#dlg");d.innerHTML=html;if(!d.open)d.showModal();return d}
export const closeDialog=()=>$("#dlg").close();
export const entry=(action,amount,note)=>[Date.now(),action,S.me.name,amount??null,note||""];

/* Changes a request only if nobody else changed its status first, and writes the history in the same save. */
export async function move(id,from,patch,action,note){
  await B.tx(async t=>{const r=await t.get("requests/"+id);
    if(!r||!from.includes(r.status))throw new Error("Someone else already updated this request. Please check it again.");
    t.update("requests/"+id,{...patch,log:[...r.log,entry(action,patch.cashReceived??patch.approvedAmount??r.cashReceived??r.amount,note)]})});
}

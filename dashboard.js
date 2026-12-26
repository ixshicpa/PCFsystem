/* Spending overview for supervisors (their department) and accounting (everyone). */
import {S,esc,r2,peso,month,today,isAcc,typeLabel,spentOf,overdue,fundCalc} from "./core.js";

/* Cash that left the box: the actual expense once closed, the released amount until then. */
const out=r=>r.status==="closed"?spentOf(r):r.cashReceived||0;
const total=list=>r2(list.reduce((s,r)=>s+out(r),0));
const group=(list,key)=>{const g={};list.forEach(r=>{const k=key(r);g[k]=r2((g[k]||0)+out(r))});return Object.entries(g)};

/* One series, so one colour and no legend. Every bar carries its value, so this is also the table. */
function bars(title,rows,note=""){
  const max=Math.max(0,...rows.map(r=>r[1]));
  return`<div class="card"><h2>${title}</h2>${note?`<p class="mu">${note}</p>`:""}${max?`<table class="bars">${rows.map(([k,v])=>`<tr title="${esc(k)}: ${peso(v)}"><th scope="row">${esc(k)}</th><td class="track"><span style="width:${v/max*100}%"></span></td><td class="amt">${peso(v)}</td></tr>`).join("")}</table>`:'<p class="mu">No cash released in this period.</p>'}</div>`;
}
function lastMonths(n){const [y,m]=today().split("-").map(Number);return Array.from({length:n},(_,i)=>new Date(Date.UTC(y,m-1-(n-1-i),1)).toISOString().slice(0,7))}

export function dashboard(){
  const paid=S.reqs.filter(r=>r.releasedAt),now=paid.filter(r=>S.all||month(r.releasedAt)===S.month),late=S.reqs.filter(overdue);
  const byValue=a=>a.sort((x,y)=>y[1]-x[1]);
  const stats=[[peso(total(now)),"Cash out"],[now.length,"Vouchers released"],[late.length,"Overdue liquidations"]];
  if(isAcc()){const f=fundCalc();stats.push([peso(f.bal),"Fund balance"],[peso(f.out),"Cash with employees"])}
  return`<div class="card"><div class="row"><div><label for="mo">Month</label><input type="month" id="mo" value="${S.month}" ${S.all?"disabled":""}></div><label class="chk"><input type="checkbox" id="moa" ${S.all?"checked":""}> All months</label></div></div>
  <div class="stats">${stats.map(([v,t])=>`<div class="card"><div class="amt">${v}</div><div class="mu">${t}</div></div>`).join("")}</div>`
  +bars("By expense type",byValue(group(now,r=>typeLabel(r)||"Unspecified")),"Actual expense once closed, released amount until then.")
  +(isAcc()?bars("By department",byValue(group(now,r=>r.dept))):"")
  +bars("Last 6 months",lastMonths(6).map(m=>[new Date(m+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"short",year:"numeric",timeZone:"UTC"}),total(paid.filter(r=>month(r.releasedAt)===m))]))
  +(late.length?`<div class="card tw"><h2>Overdue liquidations</h2><table><tr><th>Voucher</th><th>Employee</th><th>Due</th><th>Released</th></tr>${late.map(r=>`<tr><td>${esc(r.voucherNo)}</td><td>${esc(r.employee)}</td><td><span class="badge e">${esc(r.dueDate)}</span></td><td class="amt">${peso(r.cashReceived)}</td></tr>`).join("")}</table></div>`:"");
}

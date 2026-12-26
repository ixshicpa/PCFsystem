/* The tabs: home, new request, all requests, reports, audit, fund, limits, settings, users, guide. */
import * as B from "./firebase.js";
import {S,$,esc,r2,peso,today,when,month,dkey,same,isAdmin,isAcc,isSup,types,depts,typeLabel,released,isApproved,spentOf,STATUS,overdue,tasks,fundCalc,toast,niceError} from "./core.js";
import {submitRequest,card,act} from "./flow.js";
import {dashboard} from "./dashboard.js";
import {shrink} from "./files.js";

const ROLES={requester:"Requester",supervisor:"Supervisor",accounting:"Accounting"};
const sum=(list,f)=>r2(list.reduce((s,x)=>s+f(x),0));
const stats=l=>`<div class="stats">${l.map(([v,t])=>`<div class="card"><div class="amt">${v}</div><div class="mu">${t}</div></div>`).join("")}</div>`;
const table=(head,rows,empty)=>`<div class="card tw">${rows.length?`<table><tr>${head.map(h=>`<th>${h}</th>`).join("")}</tr>${rows.join("")}</table>`:`<span class="mu">${empty}</span>`}</div>`;
const opts=(list,cur)=>list.map(x=>{const [v,l]=Array.isArray(x)?x:[x,x];return`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(l)}</option>`}).join("");
const d=(id,def="")=>S.draft[id]??def;
const save=async(fn,ok,clear=[])=>{try{await fn();clear.forEach(k=>delete S.draft[k]);toast(ok);render()}catch(e){toast("Could not save. "+niceError(e))}};

function home(){
  const t=tasks(),late=S.reqs.filter(overdue);
  const top=isAcc()?stats([[t.length,"Waiting for you"],[peso(fundCalc().bal),"Fund balance"],[peso(fundCalc().out),"Cash not yet closed"],[late.length,"Overdue liquidations"]]):stats([[t.length,"Waiting for you"],[late.length,"Overdue liquidations"]]);
  return top+("Notification" in window&&Notification.permission==="default"?'<button id="notify" style="margin-bottom:12px">Notify me while this page is open</button>':"")+(t.length?t.map(card).join(""):'<div class="card mu">Nothing needs your action right now.</div>');
}

function newRequest(){
  const me=S.me,own=me.role==="requester"&&!me.admin,type=d("et");
  const mine=S.reqs.filter(r=>r.createdBy===me.uid).sort((a,b)=>b.createdAt-a.createdAt);
  return`${S.flash?`<div class="note">${esc(S.flash)}</div>`:""}<form class="card" id="nf"><h2>New request</h2><p class="mu">Cash is released at least 1 working day after approval. If you need it today, tick Urgent.</p>
  <div class="grid"><div><label>Request date</label><input id="dn" type="date" value="${esc(d("dn",today()))}"></div>
  <div><label>Employee name</label><input id="n" value="${esc(own?me.name:d("n",me.name))}" ${own?"readonly":""}></div>
  <div><label>Department</label><select id="dp" ${isAcc()?"":"disabled"}>${opts(depts(),d("dp",me.dept))}</select></div>
  <div><label>Amount (₱)</label><input id="a" type="number" min="1" step="0.01" value="${esc(d("a"))}"></div>
  <div><label>Expense type</label><select id="et"><option value="">Choose expense type</option>${opts([...types(),"Others"],type)}</select></div>
  <div ${type==="Others"?"":"hidden"}><label>Specify expense</label><input id="eo" value="${esc(d("eo"))}"></div></div>
  <label>Purpose / description</label><input id="p" value="${esc(d("p"))}">
  <label>Attach quotation or photo (optional, up to 3)</label><input type="file" id="att" accept="image/*,application/pdf" multiple><div class="mu">${S.files.map(f=>esc(f.name)).join(", ")}</div>
  <label class="chk"><input type="checkbox" id="ur" ${d("ur")?"checked":""}> Urgent (cash needed today)</label>
  <div ${d("ur")?"":"hidden"}><label>Why is it urgent?</label><input id="urr" value="${esc(d("urr"))}"></div>
  <label>Remarks (optional)</label><textarea id="rm" rows="2">${esc(d("rm"))}</textarea>
  <div class="row" style="margin-top:12px"><button class="p" id="sub">Submit request</button></div><div class="err" id="ne"></div></form>
  <h2>My requests</h2>${mine.length?mine.map(card).join(""):'<div class="card mu">You have no requests yet.</div>'}`;
}
function bindNew(){
  $("#att").onchange=e=>{const all=[...e.target.files];if(all.length>3)toast("Only the first 3 files are attached.");S.files=all.slice(0,3);render()};
  $("#nf").onsubmit=async e=>{e.preventDefault();const v=id=>$("#"+id).value;$("#sub").disabled=true;
    try{S.flash=await submitRequest({date:v("dn"),name:v("n"),dept:v("dp"),amount:v("a"),type:v("et"),other:v("eo"),purpose:v("p"),urgent:$("#ur").checked,why:v("urr"),remarks:v("rm"),files:S.files});S.draft={};S.files=[];render();window.scrollTo(0,0)}
    catch(err){$("#ne").textContent=niceError(err);$("#sub").disabled=false}};
}

function all(){
  const F={all:["All",()=>true],open:["In progress",r=>!["closed","rejected"].includes(r.status)],late:["Overdue",overdue],closed:["Closed",r=>r.status==="closed"],rej:["Rejected",r=>r.status==="rejected"]};
  const q=same(d("q"));
  const rows=S.reqs.filter(F[S.filter][1]).filter(r=>!q||same([r.no,r.voucherNo,r.employee,r.dept,r.purpose].join(" ")).includes(q)).sort((a,b)=>b.createdAt-a.createdAt);
  return`<div class="row" style="margin-bottom:8px">${Object.entries(F).map(([k,[l]])=>`<button data-f="${k}" class="${S.filter===k?"p":""}">${l}</button>`).join("")}</div>
  <input id="q" placeholder="Search name, request no., voucher no. or purpose" value="${esc(d("q"))}" style="margin-bottom:12px">${rows.slice(0,100).map(card).join("")||'<div class="card mu">Nothing here.</div>'}${rows.length>100?'<p class="mu">Showing the latest 100. Search to find older ones.</p>':""}`;
}

const inMonth=t=>S.all||month(t)===S.month;
const monthBar=(title,id)=>`<div class="card"><h2>${title}</h2><div class="row"><div><label>Month</label><input type="month" id="mo" value="${S.month}" ${S.all?"disabled":""}></div><label class="chk"><input type="checkbox" id="moa" ${S.all?"checked":""}> All months</label><button class="p" id="${id}">Download Excel</button></div></div>`;
const reqsIn=()=>S.reqs.filter(r=>inMonth(r.createdAt));
function byType(){const T={};reqsIn().filter(isApproved).forEach(r=>{const k=r.finalType||(r.type==="Others"?"Others (to be classified)":r.type||"Unspecified");T[k]=T[k]||[0,0,0];T[k][0]++;T[k][1]+=r.approvedAmount||r.amount;T[k][2]+=released(r)});return Object.entries(T).sort((a,b)=>b[1][1]-a[1][1])}
function reports(){
  const rs=reqsIn();
  return monthBar("Monthly report","xl")+stats([[rs.length,"Requests"],[peso(sum(rs,r=>r.amount)),"Requested"],[peso(sum(rs.filter(isApproved),r=>r.approvedAmount||r.amount)),"Approved"],[peso(sum(rs,released)),"Released"]])+
  "<h2>By expense type</h2>"+table(["Expense type","# Approved","Approved","Released"],byType().map(([k,v])=>`<tr><td>${esc(k)}</td><td>${v[0]}</td><td class="amt">${peso(v[1])}</td><td class="amt">${peso(v[2])}</td></tr>`),"No data for this month.");
}
const audit=()=>S.reqs.flatMap(r=>r.log.filter(l=>inMonth(l[0])).map(l=>({t:l[0],no:r.no,emp:r.employee,act:l[1],by:l[2]||"",amt:l[3],rm:l[4]||""}))).sort((a,b)=>b.t-a.t);
function auditView(){const a=audit();return monthBar("Audit log","ax")+table(["Date & time","Request","Requester","Action","Done by","Amount","Remarks"],a.slice(0,300).map(x=>`<tr><td>${when(x.t)}</td><td>${esc(x.no)}</td><td>${esc(x.emp)}</td><td>${esc(x.act)}</td><td>${esc(x.by)}</td><td class="amt">${x.amt!=null?peso(x.amt):""}</td><td>${esc(x.rm)}</td></tr>`),"No entries.")+(a.length>300?'<p class="mu">Showing 300. Download Excel for all.</p>':"")}
function excel(sheets,name){
  if(typeof XLSX==="undefined")return toast("The Excel library did not load. Refresh the page.");
  const wb=XLSX.utils.book_new();sheets.forEach(([n,rows])=>{const ws=XLSX.utils.aoa_to_sheet(rows);ws["!cols"]=rows[0].map(()=>({wch:18}));XLSX.utils.book_append_sheet(wb,ws,n)});XLSX.writeFile(wb,name);
}
function bindMonth(){
  $("#mo").onchange=e=>{if(e.target.value){S.month=e.target.value;render()}};$("#moa").onchange=e=>{S.all=e.target.checked;render()};
  if($("#xl"))$("#xl").onclick=()=>excel([["Requests",[["Request No","Date","Employee","Department","Expense Type","Purpose","Requested","Approved","Released","Voucher No","Due Date","Actual Expense","Settlement","Settlement Amount","Status","Liquidation Summary","Breakdown"],
    ...reqsIn().map(r=>[r.no,when(r.createdAt),r.employee,r.dept,typeLabel(r),r.purpose,r.amount,isApproved(r)?r.approvedAmount||r.amount:"",r.cashReceived||"",r.voucherNo||"",r.dueDate||"",r.items?spentOf(r):"",r.settleType||"",r.settleAmount||"",STATUS[r.status][0],r.liqSummary||"",(r.items||[]).map(i=>i.desc+" ("+(i.or?"OR "+i.or:"no receipt: "+i.noReason)+") "+i.amt.toFixed(2)).join("; ")])]],
    ["By Type",[["Expense Type","# Approved","Approved","Released"],...byType().map(([k,v])=>[k,...v])]]],"petty-cash-"+(S.all?"all":S.month)+".xlsx");
  if($("#ax"))$("#ax").onclick=()=>excel([["Audit Log",[["Date & Time","Request","Requester","Action","Done by","Amount","Remarks"],...audit().map(a=>[when(a.t),a.no,a.emp,a.act,a.by,a.amt??"",a.rm])]]],"audit-"+(S.all?"all":S.month)+".xlsx");
}

/* Releases and settlements since the last time money was added: what to ask to be replenished. */
function sinceReplenish(){const last=Math.max(0,...S.fund.filter(f=>f.type==="replenish"||f.type==="opening").map(f=>f.t));return fundCalc().ev.filter(e=>e.t>last&&!e.l.startsWith("Money removed")).reverse()}
function fund(){
  const f=fundCalc(),since=sinceReplenish(),counts=S.fund.filter(x=>x.type==="count").sort((a,b)=>b.t-a.t);
  return stats([[peso(f.bal),"Cash that should be in the box"],[peso(f.out),"Cash with employees (not closed)"],[peso(-sum(since,e=>e.v)),"To replenish (spent since last top-up)"]])+
  `<div class="card"><h2>Add or remove money</h2><div class="grid"><div><label>Type</label><select id="ft">${opts([["opening","Opening balance"],["replenish","Add money (replenishment)"],["decrease","Remove money (correction)"]],d("ft","replenish"))}</select></div><div><label>Amount (₱)</label><input id="fa" type="number" min="0" step="0.01" value="${esc(d("fa"))}"></div><div><label>Note</label><input id="fn" value="${esc(d("fn"))}"></div></div><button class="p" id="fadd" style="margin-top:10px">Save</button></div>
  <div class="card"><h2>Cash count</h2><p class="mu">Count the cash in the box and type the total. It is compared with ${peso(f.bal)}.</p><div class="row"><input id="cc" type="number" min="0" step="0.01" value="${esc(d("cc"))}" style="max-width:220px"><button class="p" id="cadd">Record count</button></div>
  ${counts.slice(0,5).map(c=>{const x=r2(c.amount-c.expected);return`<div class="mu">${when(c.t)} – counted ${peso(c.amount)}, expected ${peso(c.expected)} · <b>${x===0?"Matches":x>0?"Over by "+peso(x):"Short by "+peso(-x)}</b> (${esc(c.by)})</div>`}).join("")}</div>
  <div class="row sp"><h2>Fund history</h2><button id="rep">Download replenishment report</button></div>`+
  table(["Date","Description","In","Out","Balance"],f.ev.slice(0,200).map(e=>`<tr><td>${when(e.t)}</td><td>${esc(e.l)}</td><td class="amt">${e.v>0?peso(e.v):""}</td><td class="amt">${e.v<0?peso(-e.v):""}</td><td class="amt">${peso(e.b)}</td></tr>`),"No entries yet. Add the opening balance first.");
}
function bindFund(){
  const add=(x,keys)=>save(()=>B.set("fund/f"+Date.now(),{t:Date.now(),by:S.me.name,...x}),"Saved.",keys);
  $("#fadd").onclick=()=>{const a=r2($("#fa").value);if(!(a>0))return toast("Enter an amount.");add({type:$("#ft").value,amount:a,note:$("#fn").value.trim()},["fa","fn","ft"])};
  $("#cadd").onclick=()=>{if($("#cc").value==="")return toast("Type the counted amount.");add({type:"count",amount:r2($("#cc").value),expected:fundCalc().bal,note:""},["cc"])};
  $("#rep").onclick=()=>{const l=sinceReplenish();excel([["Replenishment",[["Date","Description","Cash out","Cash in"],...l.map(e=>[when(e.t),e.l,e.v<0?-e.v:"",e.v>0?e.v:""]),[],["","NET TO REPLENISH",-sum(l,e=>e.v)]]]],"replenishment-"+today()+".xlsx")};
}

const limitDept=()=>isAdmin()?S.limitDept||S.me.dept:S.me.dept;
function limits(){
  const dept=limitDept(),cfg=S.aa[dkey(dept)]||{},rules=cfg.rules||{};
  return`<div class="card"><h2>Automatic approval limits</h2>${isAdmin()?`<label>Department</label><select id="ld">${opts(depts(),dept)}</select>`:""}<p class="mu">A requester's request is approved automatically only if its type has a limit here and the amount is within all limits. Leave a box empty to always review that type. "Others" is never automatic.</p>
  <div class="grid"><div><label>Highest per request (₱)</label><input id="me" type="number" min="0" value="${esc(cfg.maxEach||"")}"></div><div><label>Total per month (₱)</label><input id="mm" type="number" min="0" value="${esc(cfg.maxMonth||"")}"></div></div>
  <h3>Limit per expense type (₱)</h3><div class="grid">${types().map((t,i)=>`<div><label>${esc(t)}</label><input type="number" min="0" id="al${i}" value="${esc(rules[t]||"")}"></div>`).join("")}</div><button class="p" id="ls" style="margin-top:12px">Save limits</button></div>`;
}
function bindLimits(){
  if($("#ld"))$("#ld").onchange=e=>{S.limitDept=e.target.value;S.draft={};render()};
  $("#ls").onclick=()=>{const rules={};types().forEach((t,i)=>{const v=r2($("#al"+i).value);if(v>0)rules[t]=v});
    save(()=>B.set("autoapprove/"+dkey(limitDept()),{rules,maxEach:r2($("#me").value),maxMonth:r2($("#mm").value)}),"Limits saved.",["me","mm",...types().map((t,i)=>"al"+i)])};
}

function settings(){
  const s=S.settings,next=(S.counters.voucher||0)+1;
  return`<div class="card"><h2>Expense types</h2><p class="mu">One per line. "Others" is always available.</p><textarea id="ty" rows="8">${esc(d("ty",types().join("\n")))}</textarea><button class="p" id="tys" style="margin-top:8px">Save expense types</button></div>
  <div class="card"><h2>Voucher</h2><div class="grid"><div><label>Company name</label><input id="vc" value="${esc(d("vc",s.company))}"></div><div><label>Voucher prefix</label><input id="vp" value="${esc(d("vp",s.prefix))}"></div><div><label>Days to liquidate</label><input id="vd" type="number" min="1" value="${esc(d("vd",s.days))}"></div><div><label>Next voucher no.</label><input id="vn" type="number" min="${next}" value="${esc(d("vn",next))}"></div></div><button class="p" id="vs" style="margin-top:10px">Save voucher settings</button></div>
  <div class="card"><h2>Company logo</h2><p class="mu">Shown at the top of the app and on printed forms.</p>${s.logo?`<img class="logo" src="${esc(s.logo)}" alt="Current logo"> <button id="lgx">Remove logo</button>`:""}<input type="file" id="lg" accept="image/*" style="margin-top:8px"></div>`;
}
function bindSettings(){
  const logo=v=>save(()=>B.set("settings/voucher",{logo:v},true),v?"Logo saved.":"Logo removed.");
  $("#lg").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const v=await shrink(f,240,"image/png",150000);await logo(v)}catch(x){toast("That file is not a picture.")}};
  if($("#lgx"))$("#lgx").onclick=()=>logo("");
  $("#tys").onclick=()=>{const list=[...new Set($("#ty").value.split("\n").map(x=>x.trim()).filter(x=>x&&x.toLowerCase()!=="others"))];save(()=>B.set("settings/expenseTypes",{list}),"Expense types saved.",["ty"])};
  $("#vs").onclick=()=>{const nx=parseInt($("#vn").value),cur=(S.counters.voucher||0)+1;
    if(nx<cur)return toast("The next number cannot be lower than "+cur+".");
    save(async()=>{await B.set("settings/voucher",{company:$("#vc").value.trim(),prefix:$("#vp").value.replace(/\//g,"-").trim()||"PCV-",days:parseInt($("#vd").value)||5},true);
      if(nx>cur)await B.tx(async t=>{const c=await t.get("settings/counters")||{};t.set("settings/counters",{voucher:Math.max(c.voucher||0,nx-1)},true)})},"Voucher settings saved.",["vc","vp","vd","vn"])};
}

function users(){
  const rows=[...S.signups].sort((a,b)=>(a.name||"").localeCompare(b.name||"")).map(u=>{
    const ro=S.roles[u.id]||{},old=!ro.role&&S.legacy[dkey(u.name)],me=u.id===S.me.uid;
    return`<tr><td>${esc(u.name)}${me?" (you)":""}</td><td>${esc(u.email)}</td><td>${me?"Admin":`<select data-u="${esc(u.id)}" data-k="role" aria-label="Role">${opts([["pending","Pending"],...Object.entries(ROLES)],ro.role||"pending")}</select>`}</td><td>${me?"":`<select data-u="${esc(u.id)}" data-k="dept" aria-label="Department">${opts([["","—"],...depts()],ro.dept||"")}</select>`}</td><td>${old?`<button data-old="${esc(u.id)}">Confirm old role: ${esc(old.role)}</button>`:""}</td></tr>`});
  return`<div class="card"><h2>Add a staff member</h2><div class="grid"><div><label>Full name</label><input id="un" maxlength="80" value="${esc(d("un"))}"></div><div><label>Email</label><input id="ue" type="email" value="${esc(d("ue"))}"></div><div><label>Role</label><select id="ur2">${opts(Object.entries(ROLES),d("ur2","requester"))}</select></div><div><label>Department</label><select id="ud">${opts(depts(),d("ud",depts()[0]))}</select></div></div><button class="p" id="uadd" style="margin-top:10px">Create account</button><p class="mu">They get an email with a link to set their own password. Ask them to check Spam too.</p></div>
  <div class="card"><h2>People</h2><p class="mu">To remove someone's access, set their role to Pending.</p></div>`+table(["Name","Email","Role","Department",""],rows,"No users yet.");
}
function bindUsers(){
  $("#uadd").onclick=async()=>{const name=$("#un").value.trim(),email=$("#ue").value.trim(),role=$("#ur2").value,dept=$("#ud").value,b=$("#uadd");
    if(!name||!email)return toast("Enter the name and email.");b.disabled=true;
    try{const id=await B.createUser(email);await B.set("signups/"+id,{name,email:email.toLowerCase(),joinedAt:Date.now()});await B.set("roles/"+id,{role,dept});
      ["un","ue","ur2","ud"].forEach(k=>delete S.draft[k]);
      try{await B.resetPassword(email);toast("Account created. A password link was emailed to "+email+".")}catch(e){toast("Account created, but the email failed. Ask them to press Forgot password.")}
      render()}
    catch(e){b.disabled=false;toast(e.code==="auth/email-already-in-use"?"That email already has an account. Ask them to sign in; they will appear in the list.":e.code==="auth/invalid-email"?"That email does not look right.":niceError(e))}};
  document.querySelectorAll("select[data-u]").forEach(el=>el.onchange=()=>{const id=el.dataset.u,n={role:"pending",dept:"",...S.roles[id]};n[el.dataset.k]=el.value;if(n.role!=="pending"&&!n.dept)n.dept=depts()[0];el.blur();save(()=>B.set("roles/"+id,{role:n.role,dept:n.dept}),"Saved.")});
  document.querySelectorAll("[data-old]").forEach(b=>b.onclick=()=>{const u=S.signups.find(x=>x.id===b.dataset.old),o=S.legacy[dkey(u.name)];
    if(confirm("Give "+u.email+" the role "+o.role+" ("+o.dept+")?"))save(()=>B.set("roles/"+u.id,{role:o.role,dept:o.dept||depts()[0]}),"Role saved.")});
}

function guide(){
  const box=(t,l)=>`<div class="card"><h2>${t}</h2><ol>${l.map(x=>`<li>${x}</li>`).join("")}</ol></div>`;
  return box("Requesting cash",["Open <b>New request</b>, fill it in and submit.","Your supervisor approves it, then Accounting releases the cash. Nobody can approve or verify their own request.","Keep every receipt and take a photo of each.","Before the due date, open <b>Home</b> and press <b>Liquidate</b>. Write what happened to the cash and list the expenses.","Bring the printed voucher, form and receipts to Accounting. Return any extra cash.","You cannot request again until your last cash is closed."])+
    (isSup()||isAcc()?box("Supervisors",["<b>Home</b> shows requests waiting for your approval.","Under <b>Limits</b>, set which requests are approved automatically.","<b>Dashboard</b> shows where the money went."]):"")+
    (isAcc()?box("Accounting",["<b>Home</b> shows cash to release, liquidations to check and overdue items.","Add the opening balance under <b>Fund</b> before the first release.","Check each liquidation, then record and close it, or return it for revision.","Count the cash regularly under <b>Fund</b>."]):"");
}

/* Main sections and their subsections. A group with only one page shows as a single link. */
function menu(){
  const staff=isSup()||isAcc();
  return[
    ["Home",[["tasks","Home"]]],
    ["Requests",[["new","New request"],["all","All requests"]]],
    ["Reports",staff?[["dash","Dashboard"],["rep","Monthly report"],["audit","Audit log"]]:[]],
    ["Petty cash fund",isAcc()?[["fund","Petty cash fund"]]:[]],
    ["Administration",[...(isAdmin()?[["users","Users"]]:[]),...(isSup()||isAdmin()?[["limits","Approval limits"]]:[]),...(isAcc()?[["settings","Settings"]]:[])]],
    ["Help",[["guide","Guide"]]]
  ].filter(g=>g[1].length);
}

export function render(){
  const me=S.me;if(!me||!me.ready)return;
  const n=tasks().length,groups=menu(),pages=groups.flatMap(g=>g[1].map(p=>[...p,g[0]]));
  if(!pages.some(p=>p[0]===S.tab))S.tab="tasks";
  const [,title,group]=pages.find(p=>p[0]===S.tab);
  if(S.shown!==S.tab){S.shown=S.tab;S.group=group} /* open the section of the page being viewed */
  const V={tasks:home,new:newRequest,all,dash:dashboard,rep:reports,audit:auditView,fund,limits,settings,users,guide};
  const focus=document.activeElement&&$("#app").contains(document.activeElement)?document.activeElement:null,fid=focus&&focus.id,pos=focus&&focus.selectionStart;
  const link=([k,l],cls="")=>`<button data-t="${k}" class="${cls}${S.tab===k?" on":""}"><span>${l}</span>${k==="tasks"&&n?`<span class="count">${n}</span>`:""}</button>`;
  const nav=groups.map(([name,list])=>list.length===1?link(list[0]):`<button class="group${name===group?" has":""}" data-g="${name}" aria-expanded="${S.group===name}"><span>${name}</span><span class="chev">${S.group===name?"▲":"▼"}</span></button>${S.group===name?list.map(p=>link(p,"sub")).join(""):""}`).join("");
  const company=esc(S.settings.company||"Petty Cash System"),logo=String(S.settings.logo||"").startsWith("data:image/")?`<img class="logo" src="${esc(S.settings.logo)}" alt="Company logo">`:"";
  $("#app").innerHTML=`<div class="shell${S.menuOpen?" open":""}"><aside class="side"><div class="brand">${logo}${company}</div><nav aria-label="Main">${nav}</nav>
    <div class="who"><b>${esc(me.name)}</b>${me.admin?"Admin":ROLES[me.role]}${me.dept&&!me.admin?" · "+esc(me.dept):""}<button id="out">Sign out</button></div></aside>
    <div class="shade"></div><div class="main"><div class="top"><button class="menu" id="menu" aria-label="Open menu">☰</button><div>${group!==title&&pages.filter(p=>p[2]===group).length>1?`<div class="crumb">${group}</div>`:""}<h1>${title}</h1></div></div><div class="content">${V[S.tab]()}</div></div></div>`;
  document.title=(n?"("+n+") ":"")+"Petty Cash System";
  for(const [k,v] of Object.entries(S.draft)){const el=document.querySelector('#app #'+k);if(el){if(el.type==="checkbox")el.checked=v;else if(!el.readOnly&&!el.disabled)el.value=v}}
  $("#out").onclick=()=>B.logout();
  document.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{S.tab=b.dataset.t;S.draft={};S.files=[];S.flash="";S.menuOpen=false;render();window.scrollTo(0,0)});
  document.querySelectorAll("[data-g]").forEach(b=>b.onclick=()=>{S.group=S.group===b.dataset.g?"":b.dataset.g;render()});
  $("#menu").onclick=()=>{S.menuOpen=true;render()};$(".shade").onclick=()=>{S.menuOpen=false;render()};
  document.querySelectorAll("#app [data-a]").forEach(b=>b.onclick=()=>act(b.dataset.a,b.dataset.i));
  document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{S.filter=b.dataset.f;render()});
  if($("#notify"))$("#notify").onclick=async()=>{await Notification.requestPermission();render()};
  /* remember what was typed, so live updates do not wipe the form */
  document.querySelectorAll("#app input[id]:not([type=file]),#app textarea[id],#app select[id]").forEach(el=>{const keep=()=>{S.draft[el.id]=el.type==="checkbox"?el.checked:el.value};el.addEventListener("input",keep);el.addEventListener("change",()=>{keep();if(el.id==="et"||el.id==="ur")render()})});
  if($("#q"))$("#q").addEventListener("input",()=>render());
  if(S.tab==="new")bindNew();if(["dash","rep","audit"].includes(S.tab))bindMonth();if(S.tab==="fund")bindFund();if(S.tab==="limits")bindLimits();if(S.tab==="settings")bindSettings();if(S.tab==="users")bindUsers();
  if(fid&&$("#"+fid)){$("#"+fid).focus();try{$("#"+fid).setSelectionRange(pos,pos)}catch(e){}}
}

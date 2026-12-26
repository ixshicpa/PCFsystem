/* The request-to-close steps: new request, approve, release, liquidate, settle. */
import * as B from "./firebase.js";
import {S,$,esc,r2,peso,today,addDays,when,dkey,usedKey,same,isAdmin,isAcc,isSup,types,typeLabel,spentOf,STATUS,STEPS,stepOf,overdue,waitingOn,task,TASK,fundCalc,toast,niceError,dialog,closeDialog,entry,move} from "./core.js";
import {preview,words} from "./print.js";
import {shrink,prepare,attachments,bindFiles} from "./files.js";

const find=id=>S.reqs.find(r=>r.id===id);
const fail=m=>{$("#e").textContent=m};
/* Runs a save, keeping the button disabled so it cannot be pressed twice. */
async function run(btn,fn,done){btn.disabled=true;try{await fn();closeDialog();if(done)toast(done)}catch(e){fail(niceError(e));btn.disabled=false}}
const buttons=(label,cls="p")=>`<div class="row" style="margin-top:12px"><button class="${cls}" id="ok">${label}</button><button id="x">Cancel</button></div><div class="err" id="e"></div>`;
const wire=()=>{$("#x").onclick=closeDialog};

export async function submitRequest(f){
  const me=S.me,own=me.role==="requester"&&!me.admin;
  const n=own?me.name:f.name.trim(),a=r2(f.amount),p=f.purpose.trim(),dept=isAcc()?f.dept:me.dept;
  if(!n||!p||!(a>0)||!f.type)throw new Error("Please fill in the employee name, amount, expense type and purpose.");
  if(f.urgent&&!f.why.trim())throw new Error("Please explain why it is urgent.");
  if(f.type==="Others"&&!f.other.trim())throw new Error("Please say what the expense is.");
  const open=S.reqs.find(r=>(r.status==="released"||r.status==="liquidated")&&(same(r.employee)===same(n)||(r.createdBy===me.uid&&same(n)===same(me.name))));
  if(open)throw new Error(n+" still has cash that is not closed ("+open.voucherNo+"). Liquidate it before requesting again.");
  const now=Date.now(),id="r"+now+Math.random().toString(36).slice(2,6),ds=today().replace(/-/g,"");
  const files=await prepare(f.files||[]);
  const cfg=S.aa[dkey(dept)]||{},lim=(cfg.rules||{})[f.type]||0,key=usedKey(dept);let auto=false;
  await B.tx(async t=>{
    const c=await t.get("settings/counters")||{},u=await t.get("autoused/"+key),used=(u&&u.total)||0;
    auto=!me.admin&&me.role==="requester"&&lim>0&&a<=lim&&(!cfg.maxEach||a<=cfg.maxEach)&&(!cfg.maxMonth||used+a<=cfg.maxMonth);
    const seq=(c["cr"+ds]||0)+1,no="CR-"+ds+"-"+String(seq).padStart(3,"0");
    t.set("settings/counters",{["cr"+ds]:seq},true);
    if(auto)t.set("autoused/"+key,{total:r2(used+a),last:id});
    t.set("requests/"+id,{...(files.length?{files:files.map(x=>x.id)}:{}),no,employee:n,dept,purpose:p,type:f.type,typeOther:f.type==="Others"?f.other.trim():"",urgent:!!f.urgent,urgentReason:f.urgent?f.why.trim():"",amount:a,dateNeeded:f.date||today(),remarks:f.remarks.trim(),status:auto?"approved":"pending",auto,usedKey:auto?key:"",createdBy:me.uid,createdAt:now,
      approvedBy:auto?"auto":null,approvedByName:"",approvedAt:auto?now:null,approvedAmount:auto?a:null,supNotes:"",
      log:[entry(auto?"Submitted and auto-approved (supervisor rule)":"Submitted request",a,f.remarks.trim()||p)]});
  });
  try{for(const x of files)await B.set("files/"+x.id,{reqId:id,uid:me.uid,name:x.name,data:x.data,at:Date.now()})}
  catch(e){return"Your request was sent, but an attachment could not be uploaded."}
  return auto?"Approved automatically. It is now with Accounting.":isSup()||isAdmin()?"Submitted. Another supervisor or the admin must approve it.":"Sent to your supervisor for approval.";
}

export function act(a,id){const r=find(id);if(!r)return;({approve,reject,release,liquidate,verify,resubmit,view,print:preview}[a])(r)}

const head=r=>`<div class="tw"><table><tr><td width="34%"><b>Employee</b></td><td>${esc(r.employee)} · ${esc(r.dept)}</td></tr><tr><td><b>Purpose</b></td><td>${esc(r.purpose)}</td></tr><tr><td><b>Expense type</b></td><td>${esc(typeLabel(r))}</td></tr><tr><td><b>Requested</b></td><td class="amt">${peso(r.amount)}</td></tr></table></div>${attachments(r)}`;

function approve(r){
  dialog(`<h2>Approve ${esc(r.no)}</h2>${head(r)}<label>Approved amount (₱)</label><input id="aa" type="number" step="0.01" value="${r.amount}"><label>Remarks (shown on the voucher)</label><textarea id="sn" rows="2"></textarea>${buttons("Approve")}<button class="d" id="rej" style="margin-top:8px">Reject instead</button>`);
  wire();bindFiles($("#dlg"));$("#rej").onclick=()=>reject(r);
  $("#ok").onclick=()=>{const v=r2($("#aa").value),sn=$("#sn").value.trim();if(!(v>0))return fail("Enter a valid amount.");
    run($("#ok"),()=>move(r.id,["pending"],{status:"approved",approvedBy:S.me.uid,approvedByName:S.me.name,approvedAt:Date.now(),approvedAmount:v,supNotes:sn},"Approved by Supervisor",sn),"Approved.")};
}

function reject(r){
  dialog(`<h2>Reject ${esc(r.no)}</h2><label>Reason</label><textarea id="rs" rows="3"></textarea>${buttons("Reject","d")}`);wire();
  $("#ok").onclick=()=>{const v=$("#rs").value.trim();if(!v)return fail("Write the reason.");
    run($("#ok"),()=>B.tx(async t=>{const cur=await t.get("requests/"+r.id);
      if(!cur||!["pending","approved"].includes(cur.status))throw new Error("Someone else already updated this request.");
      /* give an automatic approval back to the monthly limit */
      const u=isAcc()&&cur.usedKey?await t.get("autoused/"+cur.usedKey):null;
      if(u)t.set("autoused/"+cur.usedKey,{total:Math.max(0,r2(u.total-cur.amount))});
      t.update("requests/"+r.id,{status:"rejected",rejectReason:v,log:[...cur.log,entry("Rejected",cur.amount,v)]})}),"Rejected.")};
}

function release(r){
  const f=fundCalc(),max=r.approvedAmount||r.amount,short=f.started&&f.bal<max;
  dialog(`<h2>Release cash for ${esc(r.no)}</h2>${head(r)}<p class="mu">Fund balance: <b>${peso(f.bal)}</b>${f.started?"":" · Add an opening balance under Fund to turn on balance checking."}${short?' <span class="err">Not enough for the full amount.</span>':""}</p>
  <div class="grid"><div><label>Amount to release (₱)</label><input id="am" type="number" step="0.01" max="${max}" value="${max}"></div><div><label>Liquidation due date</label><input id="dd" type="date" min="${today()}" value="${addDays(today(),+S.settings.days||5)}"></div></div>
  <p class="mu">The voucher number is assigned automatically.</p><label>Accounting remarks</label><textarea id="ar" rows="2"></textarea>${buttons("Confirm release")}
  <div class="row" style="margin-top:8px"><button id="ret">Return for clarification</button><button class="d" id="rej">Reject</button></div>`);
  wire();bindFiles($("#dlg"));$("#rej").onclick=()=>reject(r);
  $("#ret").onclick=()=>{const v=$("#ar").value.trim();if(!v)return fail("Write what needs to be clarified in Accounting remarks.");run($("#ret"),()=>move(r.id,["approved"],{status:"returned",accRemarks:v},"Returned for clarification",v),"Returned to the requester.")};
  $("#ok").onclick=()=>{const am=r2($("#am").value),dd=$("#dd").value,rm=$("#ar").value.trim(),bal=fundCalc();
    if(!(am>0)||am>max)return fail("Enter an amount up to the approved "+peso(max)+".");
    if(!dd)return fail("Choose a due date.");
    if(bal.started&&am>bal.bal)return fail("The fund only has "+peso(bal.bal)+". Add money to the fund first.");
    let vn;
    run($("#ok"),()=>B.tx(async t=>{const cur=await t.get("requests/"+r.id),c=await t.get("settings/counters")||{};
      if(!cur||cur.status!=="approved")throw new Error("Someone else already updated this request.");
      const n=(c.voucher||0)+1;vn=(S.settings.prefix||"PCV-")+String(n).padStart(5,"0");
      t.set("settings/counters",{voucher:n},true);
      t.set("vouchers/"+vn,{reqId:r.id});
      t.update("requests/"+r.id,{status:"released",accRemarks:rm,voucherNo:vn,cashReceived:am,dueDate:dd,releasedAt:Date.now(),releasedBy:S.me.uid,releasedByName:S.me.name,log:[...cur.log,entry("Cash released – "+vn,am,rm)]})}).then(()=>toast("Released. Voucher "+vn+" is ready to print.")))};
}

function resubmit(r){
  dialog(`<h2>Reply to Accounting · ${esc(r.no)}</h2><div class="note">${esc(r.accRemarks)}</div><label>Your clarification</label><textarea id="rp" rows="3"></textarea>${buttons("Resubmit")}`);wire();
  $("#ok").onclick=()=>{const v=$("#rp").value.trim();if(!v)return fail("Write your clarification.");run($("#ok"),()=>move(r.id,["returned"],{status:"approved",reply:v},"Resubmitted with clarification",v),"Sent back to Accounting.")};
}

function liquidate(r){
  let items=(r.items||[]).map(i=>({...i}));let none=!!r.items&&!r.items.length,sm=r.liqSummary||"";
  const blank=()=>({date:today(),or:"",sup:"",desc:"",amt:"",noReason:""});
  if(!items.length)items=[blank()];
  const total=()=>none?0:r2(items.reduce((s,i)=>s+(+i.amt||0),0));
  const balance=()=>{const d=r2(r.cashReceived-total());return"Spent "+peso(total())+" · "+(d>0?"To return: "+peso(d):d<0?"To reimburse: "+peso(-d):"Nothing to return")};
  const field=(k,f,label,type="text",extra="")=>`<div><label>${label}</label><input type="${type}" data-k="${k}" data-f="${f}" value="${esc(items[k][f]??"")}" ${extra}></div>`;
  const draw=()=>{
    dialog(`<h2>Liquidation form</h2><div class="note"><b>Liquidation of PCV No. ${esc(r.voucherNo)}</b> · Request ${esc(r.no)}</div>${head(r)}
    <p>Amount released: <b class="amt">${peso(r.cashReceived)}</b> <span class="mu">(${esc(words(r.cashReceived))}) · Due ${esc(r.dueDate)}</span></p>
    ${r.liqRemarks?`<div class="err">Accounting returned this: ${esc(r.liqRemarks)}</div>`:""}
    <label>Summary: what actually happened to the budget</label><textarea id="sm" rows="3" maxlength="1500">${esc(sm)}</textarea>
    <label class="chk"><input type="checkbox" id="none" ${none?"checked":""}> Nothing was spent. All the cash is being returned.</label>
    ${none?"":`<h3>Breakdown of expenses</h3>${items.map((i,k)=>`<div class="line"><div class="row sp"><b>#${k+1}</b><button data-rm="${k}" aria-label="Remove line ${k+1}">✕</button></div>
      <div class="grid">${field(k,"date","Date","date")}${field(k,"desc","Description")}${field(k,"amt","Amount (₱)","number",'step="0.01" min="0"')}${field(k,"sup","Supplier / store")}${field(k,"or","OR / receipt no.")}${field(k,"noReason","No receipt? Say why")}</div>
      <label>Receipt photo ${i.photo||i.file?"(attached ✓)":"(optional)"}</label><input type="file" accept="image/*" data-ph="${k}"></div>`).join("")}<button id="ad">+ Add line</button>`}
    <p class="amt" id="bal">${balance()}</p>${buttons("Submit liquidation")}`);
    wire();
    $("#sm").oninput=e=>{sm=e.target.value};
    $("#none").onchange=e=>{none=e.target.checked;draw()};
    document.querySelectorAll("#dlg [data-k]").forEach(el=>el.oninput=()=>{items[el.dataset.k][el.dataset.f]=el.value;$("#bal").textContent=balance()});
    document.querySelectorAll("#dlg [data-ph]").forEach(el=>el.onchange=()=>{items[el.dataset.ph].file=el.files[0];el.previousElementSibling.textContent="Receipt photo (attached ✓)"});
    document.querySelectorAll("#dlg [data-rm]").forEach(b=>b.onclick=()=>{items.splice(+b.dataset.rm,1);if(!items.length)items=[blank()];draw()});
    if($("#ad"))$("#ad").onclick=()=>{if(items.length>=20)return fail("Up to 20 lines. Combine small items.");items.push(blank());draw()};
    $("#ok").onclick=()=>{
      if(!none&&items.length>20)return fail("Up to 20 lines. Combine small items.");
      if(!sm.trim())return fail("Please write a summary of what happened to the budget.");
      if(!none){const bad=items.findIndex(i=>!i.date||!i.desc.trim()||!(+i.amt>0)||(!(i.or||"").trim()&&!(i.noReason||"").trim()));
        if(bad>=0)return fail("Line "+(bad+1)+": enter the date, description, amount, and either a receipt number or why there is no receipt.")}
      run($("#ok"),async()=>{
        const out=[];
        for(const i of none?[]:items){let photo=i.photo||"";
          if(i.file){photo="p"+Date.now()+Math.random().toString(36).slice(2,7);await B.set("receipts/"+photo,{reqId:r.id,uid:S.me.uid,at:Date.now(),data:await shrink(i.file)})}
          out.push({date:i.date,or:(i.or||"").trim(),sup:(i.sup||"").trim(),desc:i.desc.trim(),amt:r2(i.amt),noReason:(i.noReason||"").trim(),photo})}
        await move(r.id,["released"],{status:"liquidated",liqSummary:sm.trim(),liqRemarks:"",items:out,liqAt:Date.now(),actualExpense:total()},isAcc()&&r.createdBy!==S.me.uid?"Liquidation recorded by Accounting":"Liquidation submitted",sm.trim())},"Liquidation submitted for checking.")};
  };
  draw();
}

export function liqTable(r){
  if(!r.items)return"";
  const d=r2(r.cashReceived-spentOf(r));
  return`${r.liqSummary?`<div class="note"><b>What happened to the budget (${esc(r.voucherNo)}):</b> ${esc(r.liqSummary)}</div>`:""}
  ${r.items.length?`<div class="tw"><table><tr><th>#</th><th>Date</th><th>Description</th><th>Supplier</th><th>Receipt</th><th>Amount</th></tr>${r.items.map((i,k)=>`<tr><td>${k+1}</td><td>${esc(i.date)}</td><td>${esc(i.desc)}</td><td>${esc(i.sup)}</td><td>${i.or?esc(i.or):'<span class="badge w">No receipt</span> '+esc(i.noReason)}${i.photo?` <button data-photo="${esc(i.photo)}">Photo</button>`:""}</td><td class="amt">${peso(i.amt)}</td></tr>`).join("")}</table></div>`:'<p class="mu">Nothing was spent.</p>'}
  <p class="amt">Spent ${peso(spentOf(r))} · ${d>0?"Excess cash to return: "+peso(d):d<0?"Additional cash needed: "+peso(-d):"No excess or shortage"}</p>`;
}
export function bindPhotos(root){root.querySelectorAll("[data-photo]").forEach(b=>b.onclick=async()=>{
  try{const p=await B.get("receipts/"+b.dataset.photo);if(!p||!p.data.startsWith("data:image/"))return toast("Photo not found.");const img=document.createElement("img");img.src=p.data;img.alt="Receipt";b.replaceWith(img)}catch(e){toast(niceError(e))}})}

function verify(r){
  const d=r2(r.cashReceived-spentOf(r)),k=d>0?"returned":d<0?"additional":"none";
  dialog(`<h2>Check &amp; settle ${esc(r.voucherNo)}</h2>${head(r)}${liqTable(r)}
  ${k==="none"?"":`<label>${k==="returned"?"Amount received back (₱)":"Amount given to the employee (₱)"}</label><input id="sa" type="number" step="0.01" value="${Math.abs(d).toFixed(2)}"><label class="chk"><input type="checkbox" id="sc"> ${k==="returned"?"I received this cash":"I gave this cash"}</label>`}
  ${buttons("Record & close")}<h3>Something wrong?</h3><textarea id="lrm" rows="2" placeholder="What must be fixed"></textarea><button class="d" id="rtn" style="margin-top:8px">Return for revision</button>`);
  wire();bindPhotos($("#dlg"));bindFiles($("#dlg"));
  $("#rtn").onclick=()=>{const v=$("#lrm").value.trim();if(!v)return fail("Write what must be fixed.");run($("#rtn"),()=>move(r.id,["liquidated"],{status:"released",liqRemarks:v},"Liquidation returned for revision",v),"Returned to the employee.")};
  $("#ok").onclick=()=>{let sa=0;if(k!=="none"){sa=r2($("#sa").value);if(!$("#sc").checked||sa!==Math.abs(d))return fail("The amount must be "+peso(Math.abs(d))+" and you must confirm the cash. Return it for revision if the figures are wrong.")}
    run($("#ok"),()=>move(r.id,["liquidated"],{status:"closed",closedAt:Date.now(),settledAt:Date.now(),settleType:k,settleAmount:sa},"Verified and closed",k==="returned"?"Excess returned "+peso(sa):k==="additional"?"Additional cash given "+peso(sa):""),"Closed.")};
}

export const tracker=r=>`<ol class="steps">${STEPS.map((s,i)=>`<li class="${r.status!=="rejected"&&i<stepOf(r)?"done":i===stepOf(r)&&r.status!=="rejected"?"now":""}">${s}</li>`).join("")}</ol>`;
export function card(r){
  const t=task(r),[label,c]=STATUS[r.status];
  return`<div class="card"><div class="row sp"><b>${esc(r.no)} · ${esc(r.employee)}</b><span class="row">${r.urgent&&["pending","approved","returned"].includes(r.status)?'<span class="badge e">Urgent</span>':""}<span class="badge ${overdue(r)?"e":c}">${overdue(r)?"Overdue":label}</span></span></div>
  <div class="mu">${esc(r.dept)} · ${esc(typeLabel(r))}${r.voucherNo?" · "+esc(r.voucherNo)+" · due "+esc(r.dueDate):""}</div><p style="margin:8px 0">${esc(r.purpose)}${r.files?.length?` <span class="mu">(${r.files.length} attachment${r.files.length>1?"s":""})</span>`:""}</p>
  <div class="row sp"><span class="amt">${peso(r.cashReceived||r.approvedAmount||r.amount)}</span><span class="mu">${waitingOn(r)?"Waiting on: "+esc(waitingOn(r)):""}</span></div>${tracker(r)}
  ${r.rejectReason?`<div class="err">Rejected: ${esc(r.rejectReason)}</div>`:""}${r.liqRemarks&&r.status==="released"?`<div class="err">Liquidation returned: ${esc(r.liqRemarks)}</div>`:""}
  <div class="row">${t?`<button class="p" data-a="${t}" data-i="${esc(r.id)}">${TASK[t]}</button>`:""}<button data-a="view" data-i="${esc(r.id)}">Details</button>${r.voucherNo?`<button data-a="print" data-i="${esc(r.id)}">Print voucher &amp; form</button>`:""}</div></div>`;
}

function view(r){
  const rows=[["Request no.",r.no],["Requested",when(r.createdAt)],["Date needed",r.dateNeeded],["Status",STATUS[r.status][0]],["Approved amount",r.approvedAmount?peso(r.approvedAmount):"—"],["Approved by",r.auto?"Automatic (supervisor rule)":r.approvedByName||"—"],["Urgent",r.urgent?r.urgentReason:"No"],["Remarks",r.remarks||"—"],["Supervisor remarks",r.supNotes||"—"],["Accounting remarks",r.accRemarks||"—"],["Reply",r.reply||"—"],["Voucher no.",r.voucherNo||"—"],["Cash released",r.cashReceived?peso(r.cashReceived):"—"]];
  const t=task(r),classify=isAcc()&&["approved","released","liquidated","closed"].includes(r.status);
  dialog(`<h2>${esc(r.no)}</h2>${tracker(r)}${head(r)}<div class="tw"><table>${rows.map(([k,v])=>`<tr><td width="34%"><b>${k}</b></td><td>${esc(v)}</td></tr>`).join("")}</table></div>${liqTable(r)}
  ${classify?`<label>Final expense type (used in reports)</label><div class="row"><select id="ft" style="flex:1"><option value="">— Not yet classified —</option>${types().map(x=>`<option ${x===r.finalType?"selected":""}>${esc(x)}</option>`).join("")}</select><button id="sft">Save</button></div>`:""}
  <details style="margin-top:8px"><summary class="mu">History</summary>${r.log.map(l=>`<div class="mu">${when(l[0])} – ${esc(l[1])} (${esc(l[2])})${l[4]?": "+esc(l[4]):""}</div>`).join("")}</details>
  <div class="row" style="margin-top:12px">${t?`<button class="p" id="ok">${TASK[t]}</button>`:""}${r.status==="released"&&isAcc()&&t!=="liquidate"?'<button id="rec">Record liquidation</button>':""}${r.voucherNo?'<button id="pr">Print voucher &amp; form</button>':""}<button id="x">Close</button></div><div class="err" id="e"></div>`);
  wire();bindPhotos($("#dlg"));bindFiles($("#dlg"));
  if($("#ok"))$("#ok").onclick=()=>act(t,r.id);
  if($("#rec"))$("#rec").onclick=()=>liquidate(r);
  if($("#pr"))$("#pr").onclick=()=>{closeDialog();preview(r)};
  if($("#sft"))$("#sft").onclick=()=>{const v=$("#ft").value;if(!v)return fail("Choose a type.");run($("#sft"),()=>move(r.id,["approved","released","liquidated","closed"],{finalType:v},"Final expense type set: "+v),"Saved.")};
}

/* Printable voucher (accounting and employee copies) and liquidation form on one A4 page. */
import {S,esc,peso,r2,dayPH,today,typeLabel,spentOf} from "./core.js";

export const words=n=>{const o=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],t=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  const f=n=>n<20?o[n]:n<100?t[(n/10)|0]+(n%10?"-"+o[n%10]:""):o[(n/100)|0]+" Hundred"+(n%100?" "+f(n%100):"");
  n=r2(n);let p=Math.floor(n),c=Math.round((n-p)*100),s="";for(const [v,nm] of [[1e9,"Billion"],[1e6,"Million"],[1e3,"Thousand"]])if(p>=v){s+=f(Math.floor(p/v))+" "+nm+" ";p%=v}
  if(p||!s)s+=f(p)||"Zero";return s.trim()+" Pesos"+(c?" and "+c+"/100":" Only")};

const CSS=`.sheet{background:#fff;color:#000;width:190mm;margin:0 auto;font:11px/1.35 Arial,Helvetica,sans-serif}.sheet *{box-sizing:border-box}
.half{min-height:135mm;padding:3mm 0}.vs{display:flex;gap:6mm;border-bottom:1.5px dashed #000;padding-bottom:3mm}
.vc{flex:1;border:1px solid #000;padding:3mm}.vh{display:flex;justify-content:space-between;align-items:center;margin-bottom:2mm;font-size:12px}.vh span{border:1px solid #000;padding:1px 6px;font-size:10px;font-weight:700}
.sheet table{border-collapse:collapse;width:100%;font-size:inherit;margin-bottom:2mm}.sheet td,.sheet th{border:1px solid #444;padding:2px 4px;text-align:left;vertical-align:top;color:#000}.sheet th{background:#eee}
.sg{display:flex;gap:6px;padding-top:9mm}.sg>div{flex:1;text-align:center;font-size:9px}.sg .nm{border-bottom:1px solid #000;font-weight:bold;font-size:10px;min-height:4mm;overflow-wrap:anywhere}
.lq h3{margin:0 0 2mm;text-align:center;font-size:13px}.lq .r td{height:6mm}`;
const PAGE=`#pv{position:fixed;inset:0;background:#777;overflow:auto;z-index:50;padding:10px}#pv .tb{display:flex;gap:8px;justify-content:center;margin-bottom:10px}
@media print{@page{size:A4;margin:10mm}body{background:#fff}body>*:not(#pv){display:none!important}#pv{position:static;background:none;padding:0;overflow:visible}#pv .tb{display:none}}`;
const style=document.createElement("style");style.textContent=CSS+PAGE;document.head.appendChild(style);

const logo=()=>String(S.settings.logo||"").startsWith("data:image/")?`<img src="${esc(S.settings.logo)}" alt="" style="max-height:9mm;max-width:30mm;vertical-align:middle;margin-right:2mm">`:"";
export function sheet(r){
  const amt=r.cashReceived,rel=r.releasedAt?dayPH(r.releasedAt):today(),appr=r.auto?"Auto-approved (supervisor rule)":r.approvedByName||"";
  const sign=list=>`<div class="sg">${list.map(([n,c])=>`<div><div class="nm">${esc(n)}</div>${c}</div>`).join("")}</div>`;
  const row=(k,v)=>`<tr><td width="38%"><b>${k}</b></td><td>${esc(v)}</td></tr>`;
  const v=lbl=>`<div class="vc"><div class="vh"><div>${logo()}${S.settings.company?`<b>${esc(S.settings.company)}</b><br>`:""}<b>PETTY CASH VOUCHER</b></div><span>${lbl}</span></div><table>
  ${row("Voucher No.",r.voucherNo)}${row("Date",rel)}${row("Paid to",r.employee)}${row("Department",r.dept)}${row("Cash Request No.",r.no)}${row("Purpose",r.purpose)}${row("Remarks",[r.remarks,r.supNotes].filter(Boolean).join(" | "))}${row("Amount requested",peso(r.amount))}${row("Amount approved",peso(r.approvedAmount||r.amount))}${row("Amount released",peso(amt))}${row("Amount in words",words(amt))}${row("Liquidation due",r.dueDate)}</table>
  ${sign([[r.releasedByName||"","Prepared by (Accounting)"],[appr,"Approved by"],[r.employee,"Received by / Date"]])}</div>`;
  const it=r.items||[],has=!!r.items,tot=spentOf(r),df=r2(amt-tot);
  const rows=Array.from({length:Math.max(5,it.length)},(_,k)=>{const i=it[k];return i?`<tr class="r"><td>${k+1}</td><td>${esc(i.date)}</td><td>${esc(i.or||"None: "+i.noReason)}</td><td>${esc(i.sup)}</td><td>${esc(i.desc)}</td><td style="text-align:right">${peso(i.amt)}</td></tr>`:'<tr class="r"><td></td><td></td><td></td><td></td><td></td><td></td></tr>'}).join("");
  return`<div class="half"><div class="vs">${v("ACCOUNTING COPY")}${v("EMPLOYEE COPY")}</div></div>
  <div class="half lq"><h3>${logo()}${S.settings.company?esc(S.settings.company)+" – ":""}LIQUIDATION FORM</h3>
  <table><tr><td width="18%"><b>Liquidation of PCV No.</b></td><td width="32%"><b>${esc(r.voucherNo)}</b></td><td width="18%"><b>Cash released</b></td><td>${peso(amt)}</td></tr>
  <tr><td><b>Employee</b></td><td>${esc(r.employee)}</td><td><b>Due date</b></td><td>${esc(r.dueDate)}</td></tr><tr><td><b>Department</b></td><td>${esc(r.dept)}</td><td><b>Cash Request No.</b></td><td>${esc(r.no)}</td></tr>
  <tr><td><b>Purpose</b></td><td>${esc(r.purpose)}</td><td><b>Expense type</b></td><td>${esc(typeLabel(r))}</td></tr></table>
  <table><tr><td><b>Summary: what actually happened to the budget</b><div style="min-height:11mm;white-space:pre-wrap">${esc(r.liqSummary||"")}</div></td></tr></table>
  <table><tr><th width="5%">#</th><th width="13%">Date</th><th width="16%">OR / Receipt No.</th><th width="21%">Supplier / Store</th><th>Description</th><th width="15%">Amount</th></tr>${rows}
  <tr><td colspan="5" style="text-align:right"><b>Total expenses</b></td><td style="text-align:right"><b>${has?peso(tot):""}</b></td></tr>
  <tr><td colspan="5" style="text-align:right">Excess returned / additional reimbursement</td><td style="text-align:right">${has?(df>0?"Return ":df<0?"Reimburse ":"")+peso(Math.abs(df)):""}</td></tr></table>
  ${sign([["","Submitted by / Date"],["","Verified by (Accounting)"],["","Approved by (Supervisor)"]])}</div>`;
}

export function preview(r){
  const p=document.createElement("div");p.id="pv";
  p.innerHTML=`<div class="tb"><button class="p" id="pp">Print</button><button id="px">Close</button></div><div class="sheet">${sheet(r)}</div>`;
  document.body.appendChild(p);
  p.querySelector("#px").onclick=()=>p.remove();p.querySelector("#pp").onclick=()=>window.print();
}

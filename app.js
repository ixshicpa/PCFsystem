/* Sign-in, roles and live data. */
import * as B from "./firebase.js";
import {S,$,esc,today,isAcc,isSup,isAdmin,tasks,TASK,task,niceError} from "./core.js";
import {render} from "./views.js";

let profileSubs=[],dataSubs=[],seen=null;
const stop=list=>{list.splice(0).forEach(u=>u())};
const box=html=>{$("#app").innerHTML=`<div class="card" style="max-width:420px;margin:30px auto"><h1>Petty Cash System</h1>${html}</div>`};
const failed=e=>box(`<p>Cannot read the data.</p><p class="err">${esc(niceError(e))}</p>`);
S.month=today().slice(0,7);

function loginScreen(){
  box(`<form id="lf"><label>Email</label><input id="lem" type="email" autocomplete="username" required><label>Password</label><input id="lpw" type="password" autocomplete="current-password" required>
  <div class="row sp" style="margin-top:12px"><button class="p">Sign in</button><button type="button" id="fp">Forgot password</button></div><div class="err" id="le"></div></form>`);
  $("#lf").onsubmit=async e=>{e.preventDefault();try{await B.login($("#lem").value.trim(),$("#lpw").value)}catch(x){$("#le").textContent="Sign-in failed. Check your email and password."}};
  $("#fp").onclick=async()=>{const m=$("#lem").value.trim();if(!m)return $("#le").textContent="Type your email first.";try{await B.resetPassword(m);$("#le").textContent="Password reset email sent."}catch(x){$("#le").textContent="Could not send the email."}};
}

function nameScreen(user){
  box(`<p class="mu">Enter your full name. The admin will then give you access.</p><label>Full name</label><input id="nm" maxlength="80"><button class="p" id="go" style="margin-top:12px">Continue</button><div class="err" id="ne"></div>`);
  $("#go").onclick=async()=>{const name=$("#nm").value.trim();if(!name)return;try{await B.set("signups/"+user.uid,{name,email:user.email,joinedAt:Date.now()});start(user,name)}catch(e){$("#ne").textContent=niceError(e)}};
}

/* Tells the person about new work while the page is open. */
function notify(){
  const now=tasks().map(r=>r.id+task(r));
  if(seen&&"Notification" in window&&Notification.permission==="granted")tasks().filter(r=>!seen.has(r.id+task(r))).forEach(r=>{try{new Notification("Petty cash: "+TASK[task(r)],{body:r.no+" · "+r.employee})}catch(e){}});
  seen=new Set(now);
}

function loadData(){
  stop(dataSubs);seen=null;
  const me=S.me,list=(name,filters,f,err)=>dataSubs.push(B.watch(name,filters,x=>{f(x);render()},err||failed));
  const one=(path,f)=>dataSubs.push(B.watchDoc(path,x=>{f(x);render()},()=>{}));
  const byId=x=>Object.fromEntries(x.map(d=>[d.id,d]));
  list("requests",isAcc()?[]:isSup()?[["dept",me.dept]]:[["createdBy",me.uid]],x=>{S.reqs=x;me.ready=true;setTimeout(notify)});
  list("autoapprove",[],x=>S.aa=byId(x),()=>{});
  one("settings/voucher",x=>Object.assign(S.settings,x||{}));
  one("settings/expenseTypes",x=>S.types=x&&x.list);
  one("settings/counters",x=>S.counters=x||{});
  if(isAcc())list("fund",[],x=>S.fund=x);
  if(isAdmin()){list("signups",[],x=>S.signups=x);list("roles",[],x=>S.roles=byId(x));list("preapproved",[],x=>S.legacy=byId(x),()=>{})}
}

async function start(user,name){
  stop(profileSubs);
  let admin=false;try{admin=!!(await B.get("admins/"+user.uid))}catch(e){}
  if(admin){S.me={uid:user.uid,name,admin,role:"accounting",dept:"Accounting Department"};return loadData()}
  profileSubs.push(B.watchDoc("roles/"+user.uid,r=>{
    if(!r||!r.role||r.role==="pending"||!r.dept){stop(dataSubs);S.me=null;box(`<p>Hi <b>${esc(name)}</b>. Your account is waiting for the admin to set your role and department. This page updates by itself.</p><button id="out">Sign out</button>`);$("#out").onclick=()=>B.logout();return}
    if(S.me&&S.me.role===r.role&&S.me.dept===r.dept)return;
    S.me={uid:user.uid,name,admin:false,role:r.role,dept:r.dept};S.reqs=[];S.tab="tasks";loadData();
  },failed));
}

B.onUser(async user=>{
  stop(profileSubs);stop(dataSubs);Object.assign(S,{me:null,reqs:[],fund:[],signups:[],roles:{},legacy:{},draft:{},flash:"",tab:"tasks",group:"",shown:"",menuOpen:false});
  if($("#dlg").open)$("#dlg").close();document.getElementById("pv")?.remove();
  if(!user)return loginScreen();
  try{const s=await B.get("signups/"+user.uid);if(!s||!s.name)return nameScreen(user);start(user,s.name)}catch(e){failed(e)}
});

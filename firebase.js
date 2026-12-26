/* The only file that talks to Firebase. Project pcfs-aebc7; all collections are prefixed pc_. */
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,signOut,sendPasswordResetEmail,createUserWithEmailAndPassword,setPersistence,inMemoryPersistence} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,collection,query,where,getDoc,setDoc,deleteDoc,onSnapshot,runTransaction} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const config={apiKey:"AIzaSyDAPkRwLP0ApXpJuM0ttpjsxV9_5aFk8V8",authDomain:"pcfs-aebc7.firebaseapp.com",projectId:"pcfs-aebc7",storageBucket:"pcfs-aebc7.firebasestorage.app",messagingSenderId:"1098436238341",appId:"1:1098436238341:web:907eddc509777deccfd06c"};
const app=initializeApp(config);
const auth=getAuth(app),fs=getFirestore(app);

/* Firestore has no nested arrays: inner arrays are stored as {__a:[...]} (the history log needs this). */
const enc=v=>Array.isArray(v)?v.map(x=>Array.isArray(x)?{__a:enc(x)}:enc(x)):(v&&typeof v==="object")?Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,enc(x)])):v;
const dec=v=>Array.isArray(v)?v.map(dec):(v&&typeof v==="object")?("__a" in v&&Object.keys(v).length===1?dec(v.__a):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,dec(x)]))):v;
const ref=path=>{const [c,id]=path.split("/");return doc(fs,"pc_"+c,id)};
const data=s=>s.exists()?dec(s.data()):null;

export const onUser=f=>onAuthStateChanged(auth,u=>f(u&&{uid:u.uid,email:u.email||""}));
export const login=(e,p)=>signInWithEmailAndPassword(auth,e,p);
export const logout=()=>signOut(auth);
export const resetPassword=e=>sendPasswordResetEmail(auth,e);
/* Creates a staff login through a second connection, so the admin stays signed in. The person sets their own password by email. */
let creator;
export async function createUser(email){
  if(!creator){creator=getAuth(initializeApp(config,"creator"));await setPersistence(creator,inMemoryPersistence)}
  const secret=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");
  const made=await createUserWithEmailAndPassword(creator,email,secret);
  await signOut(creator);
  return made.user.uid;
}
export const get=async p=>data(await getDoc(ref(p)));
export const set=(p,d,merge)=>setDoc(ref(p),enc(d),{merge:!!merge});
export const remove=p=>deleteDoc(ref(p));
export const watchDoc=(p,f,err)=>onSnapshot(ref(p),s=>f(data(s)),err);
export const watch=(name,filters,f,err)=>onSnapshot(query(collection(fs,"pc_"+name),...filters.map(([k,v])=>where(k,"==",v))),s=>f(s.docs.map(d=>({id:d.id,...dec(d.data())}))),err);
/* All reads inside fn must come before the writes. */
export const tx=fn=>runTransaction(fs,t=>fn({get:async p=>data(await t.get(ref(p))),set:(p,d,merge)=>t.set(ref(p),enc(d),{merge:!!merge}),update:(p,d)=>t.update(ref(p),enc(d))}));

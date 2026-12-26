/* Photos, PDFs and the company logo. Files are kept small so each fits in one database document. */
import * as B from "./firebase.js";
import {esc,toast,niceError} from "./core.js";

export async function shrink(file,size=1400,type="image/jpeg",max=350000){
  const img=await createImageBitmap(file);let q=.7,out;
  do{const k=Math.min(1,size/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    c.getContext("2d").drawImage(img,0,0,c.width,c.height);out=c.toDataURL(type,q);size*=.8;q-=.08}while(out.length>max&&size>100);
  return out;
}
const asDataUrl=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});

/* Turns chosen files into records ready to upload. Fails early with a readable message. */
export async function prepare(files){
  const out=[];
  for(const f of files.slice(0,3)){
    let data;
    if(f.type.startsWith("image/"))data=await shrink(f);
    else if(f.type==="application/pdf"){if(f.size>280000)throw new Error(f.name+" is too large. PDFs must be under 280 KB. Attach a photo of it instead.");data=await asDataUrl(f)}
    else throw new Error(f.name+": only photos and PDF files can be attached.");
    out.push({id:"f"+Date.now().toString(36)+Math.random().toString(36).slice(2,8),name:f.name.slice(0,80),data});
  }
  return out;
}

export const attachments=r=>(r.files||[]).length?`<div class="row" style="margin:8px 0"><b>Attachments:</b>${r.files.map((id,i)=>`<button type="button" data-file="${esc(id)}">View file ${i+1}</button>`).join("")}</div>`:"";

export function bindFiles(root){
  root.querySelectorAll("[data-file]").forEach(b=>b.onclick=async()=>{
    try{const f=await B.get("files/"+b.dataset.file);if(!f)return toast("This file was not uploaded.");
      if(f.data.startsWith("data:image/")){const img=document.createElement("img");img.src=f.data;img.alt=f.name;img.style.maxWidth="100%";b.replaceWith(img)}
      else if(f.data.startsWith("data:application/pdf;base64,")){const a=document.createElement("a");a.href=f.data;a.download=f.name;a.textContent="Download "+f.name;b.replaceWith(a)}
    }catch(e){toast(niceError(e))}});
}

// Only an explicitly connected ERP parent can receive the public item identity.
import {isDraftPreviewPath,readDraftEnvelope,type DraftEnvelope} from './erpDraftPreview';
type Session={origin:string;nonce:string};
let session:Session|null=null;
let product:{path:string;id:string}|null=null;
let draft:DraftEnvelope|null=null;
let draftTimer:ReturnType<typeof setTimeout>|undefined;
const draftListeners=new Set<()=>void>();
export function getDraftPreview(){return draft}
export function subscribeDraftPreview(listener:()=>void){draftListeners.add(listener);return()=>{draftListeners.delete(listener)}}
export function clearDraftPreview(){
  clearTimeout(draftTimer);draftTimer=undefined;
  if(draft){draft=null;draftListeners.forEach(listener=>listener())}
}
function setDraftPreview(value:DraftEnvelope){
  clearDraftPreview();draft=value;draftListeners.forEach(listener=>listener());
  draftTimer=setTimeout(clearDraftPreview,Math.max(0,value.expiresAtMs-Date.now()));
}
export const ERP_PREVIEW_PROTOCOL='najmi-preview-v1';
export function allowedErpOrigin(origin:string){
  return origin==='https://erp.najmihardware.com'||(import.meta.env.DEV&&/^http:\/\/(localhost|127\.0\.0\.1):300[0-9]$/.test(origin));
}
export function sendPreviewContext(){
  if(!session||typeof window==='undefined'||window.parent===window)return;
  const current=product?.path===window.location.pathname?product.id:null;
  window.parent.postMessage({protocol:ERP_PREVIEW_PROTOCOL,type:'PRODUCT_CONTEXT',nonce:session.nonce,publicId:current},session.origin);
}
export function connectPreview(event:MessageEvent){
  if(typeof window==='undefined'||window.parent===window||event.source!==window.parent||!allowedErpOrigin(event.origin))return;
  const value=event.data;
  if(!value||value.protocol!==ERP_PREVIEW_PROTOCOL)return;
  if(value.type==='INIT'&&typeof value.nonce==='string'&&/^[a-zA-Z0-9-]{24,80}$/.test(value.nonce)){
    if(session?.nonce!==value.nonce)clearDraftPreview();
    session={origin:event.origin,nonce:value.nonce};sendPreviewContext();return;
  }
  if(value.type==='CLEAR_DRAFT'&&session?.origin===event.origin&&value.nonce===session.nonce){clearDraftPreview();return}
  if(!isDraftPreviewPath()||session?.origin!==event.origin)return;
  const incoming=readDraftEnvelope(value,session.nonce);
  if(!incoming)return;
  setDraftPreview(incoming);
  window.parent.postMessage({protocol:ERP_PREVIEW_PROTOCOL,type:'DRAFT_ACCEPTED',nonce:incoming.nonce,requestId:incoming.requestId,expiresAtMs:incoming.expiresAtMs},session.origin);
}
export function announcePreviewProduct(id:string|null){
  product=id?{path:window.location.pathname,id}:null;sendPreviewContext();
}

export const DRAFT_TTL_MS=120_000;
export type PublicDraftPayload={product:Record<string,any>;configuration:Record<string,any>|null;visuals:{assets:any[];specifications:any[]}|null};
export type DraftEnvelope={protocol:'najmi-preview-v1';type:'DRAFT_PRODUCT';nonce:string;requestId:string;expiresAtMs:number;payload:PublicDraftPayload};
export const previewIdentifier=(value:unknown):value is string=>typeof value==='string'&&/^[a-zA-Z0-9-]{24,80}$/.test(value);
export const isDraftPreviewPath=(path=typeof location==='undefined'?'':location.pathname)=>/^\/(?:en\/)?erp-preview\/?$/.test(path);
const record=(value:unknown):value is Record<string,any>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const privateField=/token|password|secret|cost|supplier|stock_?quants|price_?audit|total_erp_stock|on_?hand|reserved|non_?sellable|org_?id|warehouse_?id|customer|email|phone|mobile|billing_?address|shipping_?address|account_?id/i;
function safeJson(value:unknown,depth=0):boolean{
  if(depth>14)return false;
  if(value===null||typeof value==='boolean')return true;
  if(typeof value==='string')return value.length<=50_000;
  if(typeof value==='number')return Number.isFinite(value);
  if(Array.isArray(value))return value.length<=5000&&value.every(child=>safeJson(child,depth+1));
  return record(value)&&Object.entries(value).every(([key,child])=>!privateField.test(key)&&safeJson(child,depth+1));
}
export function isPublicDraftPayload(value:unknown):value is PublicDraftPayload{
  if(!record(value)||Object.keys(value).some(key=>!['product','configuration','visuals'].includes(key)))return false;
  const {product,configuration,visuals}=value;
  if(!record(product)||!['string','number'].includes(typeof product.id)||!String(product.id)||String(product.id).length>100)return false;
  if(typeof product.name_en!=='string'||!product.name_en.trim()||product.name_en.length>300)return false;
  if(!Array.isArray(product.variants)||!Array.isArray(product.images))return false;
  if(configuration!==null&&(!record(configuration)||String(configuration.parent_id)!==String(product.id)))return false;
  if(visuals!==null&&(!record(visuals)||!Array.isArray(visuals.assets)||!Array.isArray(visuals.specifications)))return false;
  try{return JSON.stringify(value).length<=1_000_000&&safeJson(value)}catch{return false}
}
export function readDraftEnvelope(value:unknown,nonce:string,now=Date.now()):DraftEnvelope|null{
  if(!record(value)||value.protocol!=='najmi-preview-v1'||value.type!=='DRAFT_PRODUCT'||value.nonce!==nonce||!previewIdentifier(nonce)||!previewIdentifier(value.requestId))return null;
  if(typeof value.expiresAtMs!=='number'||!Number.isFinite(value.expiresAtMs)||value.expiresAtMs<=now||value.expiresAtMs>now+DRAFT_TTL_MS)return null;
  return isPublicDraftPayload(value.payload)?value as DraftEnvelope:null;
}

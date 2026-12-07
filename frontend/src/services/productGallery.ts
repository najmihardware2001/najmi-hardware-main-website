import type {ApiProductTemplate,ApiProductMedia} from './api';

export function productGallery(product:ApiProductTemplate|null):ApiProductMedia[]{
  const seen=new Set<string>(),priority:string[]=product?.metadata?.priorityGallery||[];
  const media=(product?.media||[]).filter(item=>{
    const url=item.webpUrl||item.originalUrl;
    if(!url||seen.has(url))return false;
    seen.add(url);return true;
  }).sort((a,b)=>{
    const ai=priority.indexOf(a.webpUrl||a.originalUrl),bi=priority.indexOf(b.webpUrl||b.originalUrl);
    return (ai<0?9999:ai)-(bi<0?9999:bi);
  });
  const primary=product?.imageUrl;
  if(!primary||!product)return media;
  const index=media.findIndex(item=>item.webpUrl===primary||item.originalUrl===primary);
  if(index>=0)return [media[index],...media.filter((_,position)=>position!==index)];
  return [{id:`primary-${product.id}`,templateId:product.id,originalUrl:primary,orderIndex:0,isPrimary:true},...media];
}

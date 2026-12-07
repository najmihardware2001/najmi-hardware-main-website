import data from '../catalogue/public-catalogue.json' with {type:'json'};
import {createCatalogueHandler} from './catalogue.mjs';
import {mergeCatalogueWithErp} from '../shared/erp-catalogue.cjs';
import searchPages from '../frontend/src/content/search-pages.json' with {type:'json'};
const catalogue=createCatalogueHandler(data);
// Share only overlapping public reads. A later request always checks publication again.
const catalogReads=new Map();
async function liveCatalogue(up){
 if(catalogReads.has(up))return catalogReads.get(up);
 const pending=(async()=>{const r=await fetch(up+'/api/v1/public/najmi/catalog',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Object.assign(Error('The connected catalogue is temporarily unavailable. Please retry.'),{status:503});return r.json()})();
 catalogReads.set(up,pending);
 try{return await pending}finally{if(catalogReads.get(up)===pending)catalogReads.delete(up)}
}
const publicPages=new Set(['/','/shop','/about','/contact','/brands/star-rope','/manufacturing','/industries','/wholesale','/bulk-quote','/find',...data.products.map(p=>'/product/'+p.id),...searchPages.collections.map(c=>'/collections/'+c.slug),...searchPages.guides.map(g=>'/guides/'+g.slug)]);
const appPage=path=>/^\/(cart|checkout|account|compare|rfq-basket|admin|quote|order-confirmation)(\/|$)/.test(path)||path==='/erp-preview'||path.startsWith('/shop/');
async function jsonBody(request){
 if(Number(request.headers.get('content-length')||0)>65536)throw Object.assign(Error('Request is too large'),{status:413});
 const reader=request.body?.getReader();let bytes=0,chunks=[];
 if(reader){while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>65536){await reader.cancel();throw Object.assign(Error('Request is too large'),{status:413})}chunks.push(value)}}
 const buffer=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.length}
 let body;try{body=JSON.parse(new TextDecoder().decode(buffer)||'{}')}catch{throw Object.assign(Error('JSON object required'),{status:400})}
 if(!body||typeof body!=='object'||Array.isArray(body))throw Object.assign(Error('JSON object required'),{status:400});
 return body;
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),production=['najmihardware.com','www.najmihardware.com'].includes(url.hostname)&&env.INDEXING_ENABLED==='true';
  const secure=response=>{
   const headers=new Headers(response.headers);headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
   if(!production)headers.set('X-Robots-Tag','noindex, nofollow');
   return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});
  };
  try{
   if(url.hostname==='najmihardware.com'&&url.protocol==='http:'){url.protocol='https:';return secure(Response.redirect(url.href,301))}
   if(url.hostname==='www.najmihardware.com'){url.hostname='najmihardware.com';url.protocol='https:';return secure(Response.redirect(url.href,301))}
   if(url.pathname==='/api'||url.pathname.startsWith('/api/')){
    const body=request.method==='POST'?await jsonBody(request):{};
    if(env.NAJMI_OS_API_URL){
     const up=String(env.NAJMI_OS_API_URL).trim().replace(/\/+$/,'');
     if(url.pathname==='/api/checkout')return secure(Response.json({message:'Please request a quotation; online checkout is disabled.'},{status:409}));
     if((request.method==='GET'||request.method==='HEAD')&&url.pathname==='/api/orders/cod-settings')return secure(Response.json({enabled:false}));
     if(request.method==='POST'&&(url.pathname==='/api/catalogue/rfq'||url.pathname==='/api/rfq')){
      const target=url.pathname==='/api/checkout'?'/api/v1/public/najmi/checkout':'/api/v1/public/najmi/rfq';
      const r=await fetch(up+target,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
      return secure(new Response(r.body,{status:r.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));
     }
     if(request.method==='GET'||request.method==='HEAD'){
      {
       const feed=await liveCatalogue(up);
       const products=mergeCatalogueWithErp(data,feed);
       if(url.pathname==='/api/health')return secure(Response.json({ok:true,service:'najmi-hardware-os-upstream',mode:'live_erp',database:'connected',rfq_enabled:feed.settings?.whatsapp_quote_enabled!==false,products:products.length},{headers:{'Cache-Control':'no-store'}}));
       if(url.pathname==='/api/banners')return secure(Response.json({banners:feed.banners||[]}));
       if(url.pathname==='/api/orders/cod-settings')return secure(Response.json({enabled:false}));
       const configurations={...data.configurations};
       for(const product of feed.products||[])if(product.photos_managed){
        const publicProduct=products.find(p=>p.erp_product_id===product.id),id=publicProduct?.id;
        if(id&&configurations[id]){
         const seen=new Set();const colour_photos=[];
         for(const photo of product.photos||[])if(photo.media_type!=='video'&&photo.color_name&&!seen.has(photo.color_name)){seen.add(photo.color_name);colour_photos.push({colour:photo.color_name,url:photo.url,generated:photo.generated})}
         configurations[id]={...configurations[id],colour_photos};
        }
       }
       const dynamic=createCatalogueHandler({...data,products,configurations,total:products.length});
       if(url.pathname.startsWith('/api/products')||url.pathname==='/api/search'){
        const result=dynamic(url.pathname,url.searchParams,'GET',body);
        // Configuration/visuals also check publication so direct product links cannot bypass it.
        const match=url.pathname.match(/^\/api\/products\/([^/]+)/);
        if(match&&!products.some(p=>String(p.id)===decodeURIComponent(match[1])||p.slug===decodeURIComponent(match[1])))return secure(Response.json({message:'Product not found'},{status:404}));
        return secure(Response.json(result.json,{status:result.status,headers:{...result.headers,'Cache-Control':'no-store'}}));
       }
      }
     }
    }
    const result=catalogue(url.pathname,url.searchParams,request.method==='HEAD'?'GET':request.method,body);
    return secure(Response.json(result.json,{status:result.status,headers:result.headers}));
   }
   if(url.pathname==='/robots.txt'&&!production)return secure(new Response('User-agent: *\nDisallow: /\n',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}));
   const english=/^\/en(?:\/|$)/.test(url.pathname),prefix=english?'/en':'';
   let path=url.pathname.slice(prefix.length)||'/';if(path!=='/')path=path.replace(/\/$/,'');
   let liveProduct=false;
   if(env.NAJMI_OS_API_URL&&/^\/product\/[^/]+$/.test(path)&&(request.method==='GET'||request.method==='HEAD')){
    const up=String(env.NAJMI_OS_API_URL).trim().replace(/\/+$/,'');
    const feed=await liveCatalogue(up);
    const ref=decodeURIComponent(path.slice('/product/'.length));
    liveProduct=mergeCatalogueWithErp(data,feed).some(p=>String(p.id)===ref||p.slug===ref);
    if(!liveProduct)return secure(new Response('Product not found',{status:404}));
   }
   const known=publicPages.has(path),interactive=appPage(path)||liveProduct;
   if(request.method==='GET'||request.method==='HEAD'){
    if(known){
     const canonicalPath=prefix+(path==='/'?'/':path);
     if(url.pathname!==canonicalPath){url.pathname=canonicalPath;return secure(Response.redirect(url.href,301))}
     const target=new URL(url);target.pathname=prefix+(path==='/'?'':path)+'/index.html';
     const response=await env.ASSETS.fetch(new Request(target,{method:request.method,headers:request.headers}));
     const headers=new Headers(response.headers);headers.set('Cache-Control','public, max-age=0, must-revalidate');
     if((path==='/shop'||path.startsWith('/collections/'))&&url.search)headers.set('X-Robots-Tag','noindex, follow');
     return secure(new Response(response.body,{status:response.status,headers}));
    }
    if(interactive){
     const target=new URL(url);target.pathname='/app.html';
     const response=await env.ASSETS.fetch(new Request(target,{method:request.method,headers:request.headers}));
     const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Robots-Tag','noindex, follow');
     return secure(new Response(response.body,{status:response.status,headers}));
    }
   }
   const response=await env.ASSETS.fetch(request);
   if(response.status===404){const headers=new Headers(response.headers);headers.set('X-Robots-Tag','noindex');return secure(new Response(response.body,{status:404,headers}))}
   return secure(response);
  }catch(error){const unavailable=error.name==='TimeoutError'||error.name==='AbortError'||(env.NAJMI_OS_API_URL&&error instanceof TypeError);return secure(Response.json({message:unavailable?'The connected service is temporarily unavailable. Please retry.':error.status?error.message:'Request could not be completed'},{status:error.status||(unavailable?503:500),headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}}))}
 }
};

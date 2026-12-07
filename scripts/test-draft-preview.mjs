import {readFileSync} from 'node:fs';
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from '../frontend/node_modules/typescript/lib/typescript.js';

const source=new URL('../frontend/src/services/erpDraftPreview.ts',import.meta.url);
const dataModule=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const compile=path=>ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const moduleUrl=dataModule(compile(source));
const {DRAFT_TTL_MS,isPublicDraftPayload,readDraftEnvelope}=await import(moduleUrl);
const resolverCode=compile(new URL('../frontend/src/services/draftCatalogueConfiguration.ts',import.meta.url)).replace(/from ['"]\.\.\/\.\.\/\.\.\/cloudflare\/catalogue.mjs['"]/,`from ${JSON.stringify(new URL('../cloudflare/catalogue.mjs',import.meta.url).href)}`);
const {draftCatalogueConfiguration}=await import(dataModule(resolverCode));
const {productGallery}=await import(dataModule(compile(new URL('../frontend/src/services/productGallery.ts',import.meta.url))));
const payload=()=>({product:{id:'SYN-DRAFT',name_en:'Synthetic draft rope',variants:[],images:[],listing_content:{features_en:['Synthetic approved feature']}},configuration:{parent_id:'SYN-DRAFT',specifications:[],colour_preferences:['Blue']},visuals:{assets:[],specifications:[]}});
const nonce='12345678-1234-4234-9234-123456789012';
const envelope=(now=Date.now())=>({protocol:'najmi-preview-v1',type:'DRAFT_PRODUCT',nonce,requestId:'22345678-1234-4234-9234-123456789012',expiresAtMs:now+DRAFT_TTL_MS,payload:payload()});

test('public frame accepts exact public configurations and rejects private nested data',()=>{
  assert.equal(isPublicDraftPayload(payload()),true);
  for(const key of ['token','cost_price','supplier_id','total_erp_stock','on_hand','reserved','stockQuants','org_id','warehouse_id','customer_email','shipping_address'])assert.equal(isPublicDraftPayload({...payload(),product:{...payload().product,variants:[{[key]:1}]}}),false);
  assert.equal(isPublicDraftPayload({...payload(),configuration:{parent_id:'OTHER'}}),false);
  assert.equal(isPublicDraftPayload({...payload(),visuals:{assets:[],specifications:[],bad:Infinity}}),false);
});
test('draft envelope rejects reused sessions, invalid requests, expired or excessively long sessions',()=>{
  const now=Date.now(),value=envelope(now);
  assert.ok(readDraftEnvelope(value,nonce,now));
  for(const invalid of [{...value,nonce:'wrong-session'},{...value,requestId:'invalid'},{...value,expiresAtMs:now},{...value,expiresAtMs:now+DRAFT_TTL_MS+1},{...value,expiresAtMs:Infinity}])assert.equal(readDraftEnvelope(invalid,nonce,now),null);
});
test('draft options reuse the actual public resolver without HTTP or enabling purchases',()=>{
  const base={parent_id:'SYN-DRAFT',specifications:[{id:12,measurement_type:'diameter',measurements:{size_value:6,size_unit:'mm'}}],
    spec_configurations:{12:{colour_options:['Blue'],units:['ROLL'],resolution:{state:'MATCHED',retail_price:'2.125',purchasable:true}}},resolutions:{}};
  const selected=draftCatalogueConfiguration(base,{specification_id:12,color:'Blue'});
  assert.deepEqual(selected.colour_options,['Blue']);assert.equal(selected.resolution.retail_price,'2.125');assert.equal(selected.resolution.purchasable,false);
  const preference=draftCatalogueConfiguration(base,{specification_id:12,requested_colour:'Green'});
  assert.equal(preference.resolution.state,'PREFERENCE_ENQUIRY');assert.equal(preference.resolution.retail_price,null);
});
test('current ERP primary photo wins while the rest of the approved gallery remains intact',()=>{
  const media=['approved-hero','detail','application'].map((name,index)=>({id:name,originalUrl:`/images/${name}.webp`,orderIndex:index,isPrimary:index===0}));
  const product={id:'SYN-DRAFT',imageUrl:'/images/current-primary.webp',media,metadata:{priorityGallery:media.map(photo=>photo.originalUrl)}};
  assert.deepEqual(productGallery(product).map(photo=>photo.originalUrl),['/images/current-primary.webp',...media.map(photo=>photo.originalUrl)]);
  product.imageUrl='/images/detail.webp';
  assert.deepEqual(productGallery(product).map(photo=>photo.originalUrl),['/images/detail.webp','/images/approved-hero.webp','/images/application.webp']);
  assert.deepEqual(media.map(photo=>photo.id),['approved-hero','detail','application']);
});

const calls=[];
const parent={postMessage:(...args)=>calls.push(args)};
globalThis.location={pathname:'/en/erp-preview'};
globalThis.window={parent,location:globalThis.location};
const bridgeCode=compile(new URL('../frontend/src/services/erpPreviewBridge.ts',import.meta.url)).replace(/from ['"]\.\/erpDraftPreview['"]/,`from ${JSON.stringify(moduleUrl)}`).replaceAll('import.meta.env.DEV','false');
const bridge=await import(dataModule(bridgeCode));
after(()=>bridge.clearDraftPreview());
test('frame accepts a snapshot only from its connected ERP parent and clears it without persistence',()=>{
  const origin='https://erp.najmihardware.com',event=data=>({origin,source:parent,data});
  bridge.connectPreview(event({protocol:'najmi-preview-v1',type:'INIT',nonce}));
  const value=envelope();
  for(const bad of [{...event(value),origin:'https://example.invalid'},{...event(value),source:{}},event({...value,nonce:'wrong-session'})]){bridge.connectPreview(bad);assert.equal(bridge.getDraftPreview(),null)}
  bridge.connectPreview(event(value));assert.equal(bridge.getDraftPreview()?.requestId,value.requestId);
  assert.ok(calls.some(([message,target])=>message.type==='DRAFT_ACCEPTED'&&message.requestId===value.requestId&&target===origin));
  bridge.connectPreview(event({protocol:'najmi-preview-v1',type:'CLEAR_DRAFT',nonce}));assert.equal(bridge.getDraftPreview(),null);
});

const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const tag=html.match(/<script data-google-tag>([\s\S]*?)<\/script>/)?.[1];
test('private preview never loads Google tracking; normal public product pages retain the approved tag',()=>{
  for(const path of ['/en/erp-preview','/erp-preview','/en/product/SYN-DRAFT']){
    const scripts=[],window={};
    vm.runInNewContext(tag,{location:{pathname:path},window,Date,document:{head:{appendChild:script=>scripts.push(script)},createElement:()=>({setAttribute(){}})}});
    if(path.endsWith('erp-preview')){assert.equal(scripts.length,0);assert.equal(window.dataLayer,undefined)}
    else{assert.equal(scripts.length,1);assert.equal(scripts[0].async,true);assert.match(scripts[0].src,/AW-954800159/);assert.equal(window.dataLayer.length,1)}
  }
});
test('deployed Worker serves both private preview routes as a non-cached, noindex app shell',async()=>{
  const worker=(await import('../cloudflare/worker.mjs')).default;
  for(const path of ['/erp-preview','/en/erp-preview']){
    const requested=[];
    const response=await worker.fetch(new Request('https://najmihardware.com'+path),{INDEXING_ENABLED:'true',ASSETS:{fetch:async request=>{requested.push(new URL(request.url).pathname);return new Response('<main id="root">Private preview shell</main>')}}});
    assert.equal(response.status,200);assert.deepEqual(requested,['/app.html']);
    assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(response.headers.get('X-Robots-Tag'),'noindex, follow');
    assert.doesNotMatch(await response.text(),/SYN-DRAFT|configuration|secret|nonce/);
  }
});

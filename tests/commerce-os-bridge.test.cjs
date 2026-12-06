const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {mergeCatalogueWithErp}=require('../shared/erp-catalogue.cjs');
const data=require('../catalogue/public-catalogue.json');

test('ERP edits preserve public IDs and A+ galleries; unpublished items stay hidden',()=>{
 const original=data.products[0];
 const live={id:'erp-id',external_id:String(original.id),sku:'ERP-SKU',name_en:'Updated ERP product',name_ar:'منتج',active:true,website_published:true,available_stock:5,price_mils:2500,selling_price:'2.500',buy_online_ready:true,variants:[]};
 const result=mergeCatalogueWithErp(data,{products:[live]});
 const updated=result.find(p=>String(p.id)===String(original.id));
 assert.equal(result.length,data.products.length);
 assert.equal(updated.name_en,live.name_en);assert.deepEqual(updated.images,original.images);
 assert.equal(updated.is_purchase_eligible,false);
 assert.ok(!mergeCatalogueWithErp(data,{products:[],unpublished_refs:[String(original.id)]}).some(p=>p.id===original.id));
});

test('ERP-managed gallery replaces bundled gallery and retains colour labels and main photo',()=>{
 const original=data.products[0];
 const photo={id:'photo-blue',url:'https://images.example.invalid/blue.webp',alt_text:'Blue rope',color_name:'Blue',position:1};
 const p={id:'erp-id',external_id:String(original.id),active:true,website_published:true,name_en:original.name_en,photos_managed:true,image_url:photo.url,photos:[{...photo,id:'other',url:'https://images.example.invalid/use.webp',position:0},photo]};
 const mapped=mergeCatalogueWithErp(data,{products:[p]}).find(item=>item.erp_product_id==='erp-id');
 assert.equal(mapped.images.length,2);assert.equal(mapped.images[0].url,photo.url);assert.equal(mapped.images[0].colour,'Blue');
 assert.deepEqual(mapped.gallery_priority_urls,mapped.images.map(item=>item.url));
 p.photos=[];p.image_url=null;
 assert.equal(mergeCatalogueWithErp(data,{products:[p]}).find(item=>item.erp_product_id==='erp-id').images.length,0);
});

test('Product videos remain separate from image cards and website stock hold wins',()=>{
 const original=data.products[0];
 const image={id:'image',url:'https://images.example.invalid/rope.webp',media_type:'image',position:0};
 const video={id:'video',url:'https://images.example.invalid/rope.mp4',media_type:'video',position:1,alt_text:'Synthetic product video'};
 const p={id:'erp-video-product',external_id:String(original.id),active:true,website_published:true,name_en:original.name_en,photos_managed:true,image_url:image.url,available_stock:17,website_stock_hold:true,photos:[image,video]};
 const mapped=mergeCatalogueWithErp(data,{products:[p]}).find(item=>item.erp_product_id===p.id);
 assert.equal(mapped.images.length,1);assert.deepEqual(mapped.card_gallery,[image.url]);
 assert.equal(mapped.videos.length,1);assert.equal(mapped.videos[0].url,video.url);
 assert.equal(mapped.inventory_quantity,0);assert.equal(mapped.stock_status,'OUT_OF_STOCK');
 assert.equal(mapped.is_purchase_eligible,false);
});

test('Cloudflare serves live ERP catalogue and RFQs, and refuses checkout',async()=>{
 let received;
 const original=data.products[0];
 const live={id:'erp-id',external_id:String(original.id),sku:'ERP-SKU',name_en:'Edited from Commerce OS',active:true,website_published:true,available_stock:7,price_mils:0,variants:[]};
 const upstream=http.createServer(async(req,res)=>{res.setHeader('content-type','application/json');
  if(req.method==='POST'){let body='';for await(const part of req)body+=part;received=JSON.parse(body);res.writeHead(201);res.end(JSON.stringify({success:true,rfq_no:'RFQ-TEST'}));}
  else res.end(JSON.stringify({products:[live],settings:{whatsapp_quote_enabled:true},unpublished_refs:[]}));
 });
 await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 try{
  const worker=(await import('../cloudflare/worker.mjs')).default;
 const env={NAJMI_OS_API_URL:'http://127.0.0.1:'+upstream.address().port,ASSETS:{fetch:async()=>new Response('<html>App preview</html>',{headers:{'content-type':'text/html'}})}};
  const call=(route,body)=>worker.fetch(new Request('http://localhost'+route,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),env);
  const p=await(await call('/api/products/'+original.id)).json();assert.equal(p.product.name_en,live.name_en);
  assert.equal((await(await call('/api/health')).json()).database,'connected');
  assert.equal((await call('/api/checkout',{items:[]})).status,409);
  const payload={customer_name:'Synthetic Customer',customer_phone:'00000000',items:[{product_id:String(original.id),qty:1}]};
  assert.equal((await call('/api/catalogue/rfq',payload)).status,201);assert.deepEqual(received,payload);
  live.external_id='new-erp-product';
  assert.equal((await call('/en/product/new-erp-product')).status,200);
  assert.equal((await call('/en/product/missing-product')).status,404);
  const added=(await(await call('/api/products/new-erp-product')).json()).product;
  assert.equal(added.primary_image.url,'');assert.deepEqual(added.images,[]);
  live.website_published=false;
  assert.equal((await call('/en/product/new-erp-product')).status,404);
 }finally{upstream.closeAllConnections();await new Promise(resolve=>upstream.close(resolve));}
});

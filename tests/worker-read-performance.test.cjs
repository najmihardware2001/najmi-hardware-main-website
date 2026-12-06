const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const data=require('../catalogue/public-catalogue.json');

test('Overlapping catalogue reads share one fetch, later publication changes and failed fetches are rechecked',async()=>{
 let hits=0,unlisted=false,fail=false;
 const original=data.products[0];
 const server=http.createServer((req,res)=>{
  hits++;setTimeout(()=>{res.writeHead(fail?503:200,{'content-type':'application/json'});res.end(JSON.stringify({products:[],unpublished_refs:unlisted?[String(original.id)]:[],settings:{}}))},35);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const worker=(await import('../cloudflare/worker.mjs')).default;
  const env={NAJMI_OS_API_URL:'http://127.0.0.1:'+server.address().port,ASSETS:{fetch:async()=>new Response('asset')}};
  const call=path=>worker.fetch(new Request('http://localhost'+path),env);
  const results=await Promise.all(['/api/health','/api/products?limit=12','/api/banners'].map(call));
  assert.deepEqual(results.map(r=>r.status),[200,200,200]);assert.equal(hits,1);
  unlisted=true;
  assert.equal((await call('/api/products/'+original.id)).status,404);assert.equal(hits,2);
  fail=true;assert.equal((await call('/api/products')).status,503);
  fail=false;assert.equal((await call('/api/products')).status,200);assert.equal(hits,4);
  assert.equal((await call('/api/orders/cod-settings')).status,200);assert.equal(hits,4);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createCatalogueApp } = require('../server/public-catalogue.cjs');
const data = require('../catalogue/public-catalogue.json');

function createMockErpServer() {
 const state = {
  rfqs: [],
  checkouts: [],
 };
 const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/api/v1/public/najmi/catalog') {
   res.writeHead(200, { 'Content-Type': 'application/json' });
   res.end(
    JSON.stringify({
     products: [
      {
       id: 'erp-live-9001',
       sku: 'NH-ROPE-12MM-BLUE',
       slug: 'nh-rope-12mm-blue',
       name_en: 'Heavy Duty 12mm Polypropylene Rope (Live ERP)',
       name_ar: 'حبل بولي بروبيلين 12 مم متين',
       short_description_en: 'Uploaded in Najmi Hardware OS Warehouse 1',
       short_description_ar: 'مضاف من نظام نجمي هاردوير',
       category: 'Ropes & Cords',
       brand: 'STAR ROPE',
       unit: 'roll',
       price_mils: 4250,
       selling_price: 4.25,
       available_stock: 48,
       active: true,
       website_published: true,
       buy_online_ready: true,
       whatsapp_quote_enabled: true,
       country_of_origin: 'India',
       variants: [
        {
         id: 'var-12mm-blue',
         sku: 'NH-ROPE-12MM-BLUE',
         size_label: '12mm x 200m',
         color_name: 'Blue',
         color_ar: 'أزرق',
         selling_price: 4.25,
         available_stock: 48,
        },
       ],
      },
     ],
     banners: [
      {
       id: 'banner-1',
       title_en: 'Shuwaikh Hardware Flash Offer',
       title_ar: 'عرض الشويخ السريع',
       is_active: true,
      },
     ],
     settings: {
      cod_enabled: true,
      whatsapp_quote_enabled: true,
      whatsapp_number: '+965 9965 2718',
      default_delivery_fee_mils: 1500,
      allowed_areas: ['Shuwaikh', 'Salmiya'],
      announcement_en: 'Live ERP connected',
      announcement_ar: 'متصل بنظام نجمي',
     },
    })
   );
   return;
  }
  if (req.method === 'POST' && (url.pathname === '/api/v1/public/najmi/rfq' || url.pathname === '/api/v1/public/najmi/checkout')) {
   let raw = '';
   req.on('data', chunk => {
    raw += chunk;
   });
   req.on('end', () => {
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname.endsWith('/rfq')) {
     state.rfqs.push(body);
     res.writeHead(200, { 'Content-Type': 'application/json' });
     res.end(JSON.stringify({ id: 'rfq-1', rfq_number: 'RFQ-TEST-001', status: 'submitted' }));
     return;
    }
    state.checkouts.push(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
     JSON.stringify({
      order: { order_number: 'SO-TEST-001', status: 'confirmed', total_amount: 8.5, items: body.items || [] },
      tracking_token: 'trk_test_001',
     })
    );
   });
   return;
  }
  res.writeHead(404);
  res.end('Not found');
 });
 return { server, state };
}

test('Najmi OS live upstream bridge serves merged ERP products, banners, COD & WhatsApp settings, RFQ and COD checkout', async t => {
 const mock = createMockErpServer();
 await new Promise(resolve => mock.server.listen(0, '127.0.0.1', resolve));
 t.after(() => mock.server.close());
 const erpAddr = mock.server.address();
 const upstreamUrl = `http://127.0.0.1:${erpAddr.port}`;

 const app = createCatalogueApp(data, { upstreamUrl });
 const webServer = http.createServer(app);
 await new Promise(resolve => webServer.listen(0, '127.0.0.1', resolve));
 t.after(() => webServer.close());
 const webAddr = webServer.address();
 const base = `http://127.0.0.1:${webAddr.port}`;

 const health = await (await fetch(`${base}/api/health`)).json();
 assert.equal(health.service, 'najmi-hardware-os-upstream');
 assert.equal(health.mode, 'live_erp');
 assert.equal(health.database, 'connected');
 assert.equal(health.products, 66);

 const list = await (await fetch(`${base}/api/products?q=NH-ROPE-12MM-BLUE`)).json();
 assert.equal(list.total, 1);
 assert.equal(list.products[0].sku, 'NH-ROPE-12MM-BLUE');
 assert.equal(list.products[0].variants[0].selling_price, 4.25);
 assert.equal(list.products[0].variants[0].inventory_quantity, 48);

 const banners = await (await fetch(`${base}/api/banners`)).json();
 assert.equal(banners.banners.length, 1);
 assert.equal(banners.banners[0].title_en, 'Shuwaikh Hardware Flash Offer');

 const cod = await (await fetch(`${base}/api/orders/cod-settings`)).json();
 assert.equal(cod.enabled, true);
 assert.equal(cod.whatsappQuoteEnabled, true);
 assert.equal(cod.standardDeliveryFee, 1.5);

 const quoteRes = await fetch(`${base}/api/cart/quote`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ items: [{ productId: 'erp-live-9001', sku: 'NH-ROPE-12MM-BLUE', qty: 2 }], area: 'Shuwaikh' }),
 });
 assert.equal(quoteRes.status, 200);
 const quoteJson = await quoteRes.json();
 assert.equal(quoteJson.delivery_available, true);
 assert.equal(quoteJson.subtotal, 8.5);
 assert.equal(quoteJson.delivery_fee, 1.5);
 assert.equal(quoteJson.total, 10);

 const rfqRes = await fetch(`${base}/api/catalogue/rfq`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ customerName: 'Ali Trade', phone: '+965 55550000', items: [{ sku: 'NH-ROPE-12MM-BLUE', qty: 2 }] }),
 });
 assert.equal(rfqRes.status, 200);
 assert.equal((await rfqRes.json()).rfq_number, 'RFQ-TEST-001');
 assert.equal(mock.state.rfqs.length, 1);

 const checkoutRes = await fetch(`${base}/api/checkout`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ customer: { name: 'Ali Trade', phone: '+965 55550000' }, items: [{ sku: 'NH-ROPE-12MM-BLUE', qty: 2 }] }),
 });
 assert.equal(checkoutRes.status, 200);
 const checkoutJson = await checkoutRes.json();
 assert.equal(checkoutJson.order.order_number, 'SO-TEST-001');
 assert.equal(mock.state.checkouts.length, 1);

 // Also verify Cloudflare Worker proxy delegates cleanly when NAJMI_OS_API_URL is configured
 const worker = (await import('../cloudflare/worker.mjs')).default;
 const workerHealth = await worker.fetch(new Request('https://najmihardware.com/api/health'), {
  NAJMI_OS_API_URL: upstreamUrl,
  ASSETS: {
   async fetch() {
    return new Response('ok', { status: 200, headers: { 'Content-Type': 'text/html' } });
   },
  },
 });
 assert.equal(workerHealth.status, 200);
 const workerJson = await workerHealth.json();
 assert.equal(workerJson.service, 'najmi-hardware-os-upstream');
 assert.equal(workerJson.mode, 'live_erp');
 assert.equal(workerJson.database, 'connected');
 assert.equal(workerJson.products, 1);
});

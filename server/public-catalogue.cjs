const express = require('express');

function mapErpProduct(p, fallback) {
 const base = fallback ? { ...fallback } : {
  id: p.id,
  sku: p.sku,
  slug: p.slug || String(p.sku || p.id).toLowerCase(),
  name_en: p.name_en,
  name_ar: p.name_ar || p.name_en,
  short_description_en: p.short_description_en || '',
  short_description_ar: p.short_description_ar || p.short_description_en || '',
  details_en: p.short_description_en || '',
  details_ar: p.short_description_ar || '',
  status: p.active && p.website_published ? 'ACTIVE' : 'INACTIVE',
  currency: 'KWD',
  category_id: 1170,
  category: { id: 1170, slug: String(p.category || 'hardware').toLowerCase().replace(/[^a-z0-9]+/g, '-'), name_en: p.category || 'Hardware', name_ar: p.category || 'هاردوير', priority: 10 },
  brand: { id: 1, name: p.brand || 'Najmi Hardware', name_en: p.brand || 'Najmi Hardware', name_ar: p.brand || 'نجمي هاردوير', slug: 'najmi-hardware' },
  primary_image: { url: p.image_url || '/uploads/aplus-approved-20261112/NEW-22--studio.webp', width: 800, height: 800, alt_en: p.name_en, alt_ar: p.name_ar || p.name_en },
  card_gallery: [p.image_url || '/uploads/aplus-approved-20261112/NEW-22--studio.webp'],
  images: [{ id: 'erp-' + p.id, url: p.image_url || '/uploads/aplus-approved-20261112/NEW-22--studio.webp', order: 1, image_order: 1 }],
  enquiry_colours: (p.variants || []).map(v => v.color_name).filter(Boolean),
  custom_fields: {
   country_of_origin: p.country_of_origin || undefined,
   whatsapp_quote_enabled: p.whatsapp_quote_enabled !== false,
  },
  discovery: { materials: [], constructions: [], skus: [p.sku, ...(p.variants || []).map(v => v.sku)] },
 };

 const avail = Number(p.available_stock || 0);
 const sellPrice = Number(p.price_mils || 0) > 0 ? p.selling_price : base.selling_price;
 const buyReady = Boolean(p.buy_online_ready);
 const variants = (p.variants && p.variants.length > 0 ? p.variants : [{
  id: p.id,
  sku: p.sku,
  size_label: 'Standard',
  color_name: '',
  selling_price: sellPrice,
 }]).map(v => ({
  id: v.id || p.id,
  sku: v.sku || p.sku,
  color: v.color_name || undefined,
  color_ar: v.color_ar || undefined,
  selling_unit: p.unit || 'pcs',
  price_approved: buyReady || Number(p.price_mils || 0) > 0,
  selling_price: v.selling_price || sellPrice,
  inventory_quantity: avail,
  verified_stock: avail,
  is_purchase_eligible: buyReady,
  attributes: { size_label: v.size_label || '' },
 }));

 return {
  ...base,
  sku: p.sku || base.sku,
  name_en: p.name_en || base.name_en,
  name_ar: p.name_ar || base.name_ar,
  base_price: sellPrice,
  selling_price: sellPrice,
  regular_price: sellPrice,
  inventory_quantity: avail,
  verified_stock: avail,
  stock_status: avail > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
  price_approved: buyReady || Number(p.price_mils || 0) > 0,
  is_purchase_eligible: buyReady,
  variant_count: variants.length,
  variants,
 };
}

function mergeCatalogueWithErp(staticData, erpFeed) {
 const staticList = staticData.products || [];
 const byKey = new Map();
 for (const item of staticList) {
  if (item.sku) byKey.set(String(item.sku).toUpperCase(), item);
  if (item.source_id) byKey.set(String(item.source_id).toUpperCase(), item);
  if (item.slug) byKey.set(String(item.slug).toLowerCase(), item);
 }

 const merged = [];
 const usedKeys = new Set();
 for (const ep of (erpFeed.products || [])) {
  const match =
   byKey.get(String(ep.sku || '').toUpperCase()) ||
   byKey.get(String(ep.slug || '').toLowerCase()) ||
   null;
  if (match) usedKeys.add(String(match.id));
  merged.push(mapErpProduct(ep, match));
 }
 for (const sp of staticList) {
  if (!usedKeys.has(String(sp.id))) merged.push(sp);
 }
 return merged;
}

function createCatalogueApp(data, options = {}) {
 const upstreamUrl = String(options.upstreamUrl !== undefined ? options.upstreamUrl : (process.env.NAJMI_OS_API_URL || '')).trim().replace(/\/+$/, '');
 const app = express();
 app.disable('x-powered-by');
 // serverless-http 3 supplies a pre-read Buffer on Express 5. Parse it before
 // express.json(), which otherwise treats the completed stream as already read.
 app.use((req, res, next) => {
  if (!Buffer.isBuffer(req.body)) return next();
  if (req.body.length > 65536) return res.status(413).json({ message: 'Request is too large' });
  if (!req.body.length) { req.body = {}; return next(); }
  try {
   req.body = JSON.parse(req.body.toString('utf8'));
   if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw Error();
   next();
  } catch {
   return res.status(400).json({ message: 'JSON object required' });
  }
 });
 app.use(express.json({ limit: '64kb' }));
 app.use('/api', (req, res, next) => { res.set('X-Robots-Tag', 'noindex'); next(); });

 async function fetchErpCatalog(q = '') {
  if (!upstreamUrl) return null;
  const qs = q ? '?q=' + encodeURIComponent(q) : '';
  const r = await fetch(upstreamUrl + '/api/v1/public/najmi/catalog' + qs, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw Error('Upstream ERP HTTP ' + r.status);
  return await r.json();
 }

 app.get('/api/health', async (req, res) => {
  if (upstreamUrl) {
   try {
    const feed = await fetchErpCatalog('');
    const merged = mergeCatalogueWithErp(data, feed);
    return res.json({ ok: true, service: 'najmi-hardware-os-upstream', mode: 'live_erp', database: 'connected', products: merged.length });
   } catch {
    // Fall back cleanly if local ERP process is temporarily down
   }
  }
  return res.json({ ok: true, service: 'najmi-public-catalogue', mode: 'catalogue', database: 'not-configured', products: data.total });
 });

 app.get('/api/categories', (req, res) => res.json(data.categories));
 app.get('/api/brands', (req, res) => res.json(data.brands));

 app.get('/api/banners', async (req, res) => {
  if (upstreamUrl) {
   try {
    const feed = await fetchErpCatalog('');
    return res.json({ banners: feed.banners || [] });
   } catch {}
  }
  return res.json({ banners: [] });
 });

 app.get('/api/orders/cod-settings', async (req, res) => {
  if (upstreamUrl) {
   try {
    const feed = await fetchErpCatalog('');
    const ws = feed.settings || {};
    return res.json({
     enabled: ws.cod_enabled !== false,
     whatsappQuoteEnabled: ws.whatsapp_quote_enabled !== false,
     whatsappNumber: ws.whatsapp_number || '+965 9965 2718',
     standardDeliveryFee: Number(ws.default_delivery_fee_mils || 1500) / 1000,
     allowedAreas: ws.allowed_areas || [],
     instructionsEn: ws.announcement_en || 'Cash on Delivery & WhatsApp Quotes enabled via Najmi Hardware OS.',
     instructionsAr: ws.announcement_ar || 'الدفع عند الاستلام وطلبات عرض السعر عبر نظام نجمي هاردوير.',
    });
   } catch {}
  }
  return res.json({ enabled: false });
 });

 app.get(['/api/products', '/api/search'], async (req, res) => {
  const q = String(req.query.q || req.query.search || '').toLocaleLowerCase();
  let sourceList = data.products;
  let cacheHeader = 'public,max-age=300';
  if (upstreamUrl) {
   try {
    const feed = await fetchErpCatalog('');
    sourceList = mergeCatalogueWithErp(data, feed);
    cacheHeader = 'no-store';
   } catch {}
  }
  const products = sourceList.filter(p =>
   (!q || [p.name_en, p.name_ar, p.sku, p.source_id, p.category?.name_en, p.category?.name_ar, p.discovery?.skus?.join(' ')].join(' ').toLocaleLowerCase().includes(q)) &&
   (!req.query.category || p.category?.slug === req.query.category) &&
   (!req.query.category_id || String(p.category_id) === req.query.category_id) &&
   (!req.query.brand_id || String(p.brand_id) === req.query.brand_id)
  );
  let offset = Number(req.query.offset || 0);
  if (req.query.cursor) try { offset = Number(Buffer.from(String(req.query.cursor), 'base64').toString().split(':')[1]); } catch {}
  offset = Number.isFinite(offset) ? Math.max(0, offset) : 0;
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 24));
  res.set('Cache-Control', cacheHeader).json({
   products: products.slice(offset, offset + limit),
   total: products.length,
   next_cursor: offset + limit < products.length ? Buffer.from('offset:' + (offset + limit)).toString('base64') : null,
  });
 });

 app.get('/api/products/:id/configuration', (req, res) => {
  const c = data.configurations[req.params.id];
  if (!c) return res.status(404).json({ message: 'Product not found' });
  res.json(c);
 });
 app.get('/api/products/:id/visuals', (req, res) => {
  const c = data.visuals[req.params.id];
  if (!c) return res.status(404).json({ message: 'Product not found' });
  res.json(c);
 });
 app.get('/api/products/:id', async (req, res) => {
  if (upstreamUrl) {
   try {
    const feed = await fetchErpCatalog('');
    const merged = mergeCatalogueWithErp(data, feed);
    const hit = merged.find(p => String(p.id) === req.params.id || p.slug === req.params.id || String(p.sku) === req.params.id);
    if (hit) return res.set('Cache-Control', 'no-store').json({ product: hit });
   } catch {}
  }
  const p = data.products.find(p => String(p.id) === req.params.id || p.slug === req.params.id);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  res.json({ product: p });
 });

 app.post('/api/catalogue/resolve', (req, res) => {
  const config = data.configurations[req.body.parent_id], c = req.body.criteria || {};
  if (!config) return res.status(404).json({ message: 'Product not found' });
  const matches = config.specifications.filter(s => (c.specification_id == null || String(s.id) === String(c.specification_id)) && ['size_value', 'size_unit', 'length_value', 'length_unit'].every(k => c[k] == null || String(c[k]) === String(s.measurements[k])));
  const spec = matches.length === 1 ? matches[0] : null, selected = spec ? data.spec_configurations[req.body.parent_id]?.[spec.id] : null;
  if (!selected) return res.json({ ...config, resolution: { state: 'INCOMPLETE', matches: 0, purchasable: false, blocked_reasons: ['SELECT_SPECIFICATION'] } });
  let resolution = data.resolutions[req.body.parent_id]?.[spec.id + '|' + (c.unknown_colour ? '__unknown' : c.color)] || selected.resolution;
  if (c.requested_colour) resolution = { state: 'PREFERENCE_ENQUIRY', matches: 0, purchasable: false, retail_price: null, blocked_reasons: ['COLOUR_PREFERENCE_REQUIRES_CONFIRMATION'] };
  res.set('Cache-Control', 'no-store').json({ ...selected, requested_colour: c.requested_colour || '', resolution: { ...resolution, purchasable: false, availability: 'CONFIRMATION_REQUIRED' } });
 });

 app.post('/api/cart/quote', async (req, res, next) => {
  if (!upstreamUrl) {
   return res.status(503).set('Cache-Control', 'no-store').json({ error: { code: 'HOSTED_DATABASE_REQUIRED', message: 'Online sign-in and stored orders need the hosted database. Please send your requirements to Najmuddin using WhatsApp.' } });
  }
  try {
   const feed = await fetchErpCatalog('');
   const erpProducts = feed.products || [];
   let subtotal = 0;
   for (const line of (Array.isArray(req.body?.items) ? req.body.items : [])) {
    const qty = Math.max(1, Number(line.qty || line.quantity || 1));
    const pid = String(line.productId || '');
    const vid = String(line.variantId || '');
    const sku = String(line.sku || '').toUpperCase();
    const match = erpProducts.find(ep =>
     String(ep.id) === pid ||
     String(ep.sku || '').toUpperCase() === sku ||
     (ep.variants || []).some(v => String(v.id) === vid || String(v.sku || '').toUpperCase() === sku)
    );
    const varMatch = match?.variants?.find(v => String(v.id) === vid || String(v.sku || '').toUpperCase() === sku);
    const unitPrice = Number(varMatch?.selling_price || match?.selling_price || 0);
    subtotal += unitPrice * qty;
   }
   const deliveryFee = Number(feed.settings?.default_delivery_fee_mils ?? 1500) / 1000;
   return res.set('Cache-Control', 'no-store').json({
    subtotal: Number(subtotal.toFixed(3)),
    delivery_fee: Number(deliveryFee.toFixed(3)),
    total: Number((subtotal + deliveryFee).toFixed(3)),
    delivery_available: true,
    currency: 'KWD',
   });
  } catch (err) {
   return next(err);
  }
 });

 app.post('/api/checkout', async (req, res, next) => {
  if (!upstreamUrl) {
   return res.status(503).set('Cache-Control', 'no-store').json({ error: { code: 'HOSTED_DATABASE_REQUIRED', message: 'Online sign-in and stored orders need the hosted database. Please send your requirements to Najmuddin using WhatsApp.' } });
  }
  try {
   const upstream = await fetch(upstreamUrl + '/api/v1/public/najmi/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req.body),
   });
   const body = await upstream.json().catch(() => ({}));
   return res.status(upstream.status).set('Cache-Control', 'no-store').json(body);
  } catch (err) {
   return next(err);
  }
 });

 app.post(['/api/catalogue/rfq', '/api/rfq'], async (req, res, next) => {
  if (!upstreamUrl) {
   return res.status(503).set('Cache-Control', 'no-store').json({ error: { code: 'HOSTED_DATABASE_REQUIRED', message: 'Online sign-in and stored orders need the hosted database. Please send your requirements to Najmuddin using WhatsApp.' } });
  }
  try {
   const upstream = await fetch(upstreamUrl + '/api/v1/public/najmi/rfq', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req.body),
   });
   const body = await upstream.json().catch(() => ({}));
   return res.status(upstream.status).set('Cache-Control', 'no-store').json(body);
  } catch (err) {
   return next(err);
  }
 });

 app.use('/api', (req, res) => res.status(503).set('Cache-Control', 'no-store').json({ error: { code: 'HOSTED_DATABASE_REQUIRED', message: 'Online sign-in and stored orders need the hosted database. Please send your requirements to Najmuddin using WhatsApp.' } }));
 app.use((err, req, res, next) => { if (res.headersSent) return next(err); res.status(err.status || 400).json({ message: 'Invalid request' }); });
 return app;
}

module.exports = { createCatalogueApp, mergeCatalogueWithErp };

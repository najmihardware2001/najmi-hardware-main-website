function mapErpProduct(p, fallback) {
 const base = fallback ? { ...fallback } : {
  id: p.external_id || p.id,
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
  primary_image: { url: p.image_url || '', width: 800, height: 800, alt_en: p.name_en, alt_ar: p.name_ar || p.name_en },
  card_gallery: p.image_url ? [p.image_url] : [],
  images: p.image_url ? [{ id: 'erp-' + p.id, url: p.image_url, order: 1, image_order: 1 }] : [],
  enquiry_colours: (p.variants || []).map(v => v.color_name).filter(Boolean),
  custom_fields: {
   country_of_origin: p.country_of_origin || undefined,
   whatsapp_quote_enabled: p.whatsapp_quote_enabled !== false,
  },
  discovery: { materials: [], constructions: [], skus: [p.sku, ...(p.variants || []).map(v => v.sku)] },
 };

 const avail = p.website_stock_hold ? 0 : Number(p.available_stock || 0);
 const photos=p.photos_managed ? [...(p.photos||[])].filter(photo=>photo.media_type!=='video').sort((a,b)=>Number(b.url===p.image_url)-Number(a.url===p.image_url)||a.position-b.position).map((photo,index)=>({id:photo.id,url:photo.url,alt_en:photo.alt_text||p.name_en,colour:photo.color_name||undefined,generated:photo.generated,image_order:index+1,order:index+1})) : null;
 const videos=(p.photos||[]).filter(photo=>photo.media_type==='video').map(photo=>({id:photo.id,url:photo.url,alt_en:photo.alt_text||p.name_en,colour:photo.color_name||undefined,generated:photo.generated}));
 const sellPrice = Number(p.price_mils || 0) > 0 ? p.selling_price : null;
 const buyReady = false; // Quote-first handover; retail needs verified SKU-level stock.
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
  videos,
  ...(photos ? {images:photos,card_gallery:photos.map(photo=>photo.url),gallery_priority_urls:photos.map(photo=>photo.url),primary_image:{...base.primary_image,url:p.image_url||photos[0]?.url||''}} : {}),
  sku: p.sku || base.sku,
  erp_product_id: p.id,
  status: p.active && p.website_published ? 'ACTIVE' : 'INACTIVE',
  short_description_en: p.short_description_en || base.short_description_en,
  short_description_ar: p.short_description_ar || base.short_description_ar,
  details_en: p.details_en || base.details_en,
  details_ar: p.details_ar || base.details_ar,
  ...(p.image_url && p.image_url !== base.primary_image?.url ? {primary_image: {...base.primary_image, url:p.image_url}} : {}),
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
  byKey.set(String(item.id), item);
  if (item.sku) byKey.set(String(item.sku).toUpperCase(), item);
  if (item.source_id) byKey.set(String(item.source_id).toUpperCase(), item);
  if (item.slug) byKey.set(String(item.slug).toLowerCase(), item);
 }

 const merged = [];
 const usedKeys = new Set((erpFeed.unpublished_refs || []).map(String));
 for (const ep of (erpFeed.products || [])) {
  const match =
   byKey.get(String(ep.external_id || '')) ||
   byKey.get(String(ep.source_id || '').toUpperCase()) ||
   byKey.get(String(ep.sku || '').toUpperCase()) ||
   byKey.get(String(ep.slug || '').toLowerCase()) ||
   null;
  if (match) usedKeys.add(String(match.id));
  if (ep.active && ep.website_published) merged.push(mapErpProduct(ep, match));
 }
 for (const sp of staticList) {
  if (!usedKeys.has(String(sp.id))) merged.push(sp);
 }
 return merged;
}


module.exports = {mergeCatalogueWithErp};

import BrandedProductImage from '../../components/BrandedProductImage';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useStore } from '../../StoreContext';
import {loadCatalogue} from '../../services/catalogueDiscovery';
import { api, type ApiProductTemplate } from '../../services/api';
import { BUSINESS_CONTACTS, generalQuoteUrl } from '../../services/businessContacts';
import ProductCard from '../../components/ProductCard';
import ManufacturingVideo from '../../components/ManufacturingVideo';
const RopeFinder=lazy(()=>import('../../components/RopeFinder'));
import CardSlideshowControl from '../../components/CardSlideshowControl';
import {getInitialCatalogue} from '../../services/initialCatalogue';
import searchPages from '../../content/search-pages.json';

export default function HomePage() {
 const {i18n}=useTranslation(),ar=i18n.language==='ar-KW',say=(en:string,arabic:string)=>ar?arabic:en;
 const {dispatch,showToast}=useStore();
 const [finderOpen,setFinderOpen]=useState(false);
 const [products,setProducts]=useState<ApiProductTemplate[]>(()=>getInitialCatalogue().products),[loading,setLoading]=useState(()=>!getInitialCatalogue().products.length),[error,setError]=useState('');
 const [banner,setBanner]=useState<{title_en:string;title_ar:string;subtitle_en:string;target_url:string}|null>(null);
 useEffect(()=>{
  let active=true;
  if(!products.length){
   loadCatalogue().then(items=>{if(active)setProducts(items)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
  }else{
   fetch('/api/health').then(r=>r.ok?r.json():null).then(h=>{
    if(h&&h.database==='connected'&&active){
     api.getStorefrontProducts({take:100}).then(res=>{if(active&&res.items.length)setProducts(res.items)}).catch(()=>{});
     fetch('/api/banners').then(r=>r.ok?r.json():null).then(b=>{if(active&&b?.banners?.[0])setBanner(b.banners[0])}).catch(()=>{});
    }
   }).catch(()=>{});
  }
  return()=>{active=false};
 },[]);
 const byRef=(ref:string)=>products.find(p=>p.metadata?.parentReference===ref),hero=byRef('ROP-002')||products[0];
 const selected=['ROP-003','ROP-004','ROP-005','ROP-014','ROP-042','ROP-019','ROP-036','ROP-044'].map(byRef).filter((p):p is ApiProductTemplate=>!!p);
 const families=[
  {query:'ropes-kuwait',name:say('Ropes & cordage','الحبال ومستلزماتها'),sub:say('Twisted, braided & wire','مفتولة ومجدولة وسلكية'),product:hero},
  {query:'twine-kuwait',name:say('Twines & binding','الخيوط والربط'),sub:say('For tying & packaging','للربط والتغليف'),product:byRef('ROP-032')},
  {query:'ribbons-kuwait',name:say('Ribbons & tapes','الأشرطة والشرائط'),sub:say('Colours, finishes & widths','ألوان وتشطيبات وعروض'),product:byRef('ROP-036')},
  {query:'bag-handles-kuwait',name:say('Bag handles & laces','مقابض وأربطة الأكياس'),sub:say('Cord, satin & cotton handles','مقابض حبال وساتان وقطن'),product:byRef('NEW-04')},
 ].filter(f=>f.product);
 const addCart=(event:React.MouseEvent,product:ApiProductTemplate)=>{event.preventDefault();const v=product.variants?.[0];if(!v?.purchaseEligible||!v.isInStock||v.pricingStatus!=='APPROVED'||v.retailPrice==null)return;dispatch({type:'ADD_TO_CART',payload:{productId:product.id,variantId:v.id,quantity:1,productName:product.name,productNameAr:product.nameAr,productCode:product.code,imageUrl:product.imageUrl,variantSku:v.sku,variantDiameter:v.diameterMm?`${v.diameterMm}mm`:undefined,variantLength:v.lengthValue?`${v.lengthValue} ${v.lengthUnit||'m'}`:undefined,variantColor:v.color,sellingUnit:v.sellingUnit,price:Number(v.retailPrice),isInStock:v.isInStock}});showToast(say('Added to cart','تمت الإضافة إلى السلة'))};
 return <div className="im-home">
  {banner && (
   <div className="im-service-strip" data-testid="najmi-live-banner" style={{background:'#0f172a',color:'#f8fafc'}}>
    <div className="im-wrap">
     <strong>{ar?(banner.title_ar||banner.title_en):banner.title_en}</strong>
     {banner.subtitle_en && <span>{banner.subtitle_en}</span>}
     <Link to={(banner.target_url||'/shop').replace(/^\/en(?=\/|$)/,'')||'/'} style={{color:'#5eead4',textDecoration:'underline'}}>{say('View offer','عرض المزيد')}</Link>
    </div>
   </div>
  )}
  <section className="im-hero" aria-labelledby="home-title"><div className="im-wrap im-hero-grid">
   <div className="im-hero-copy"><p className="im-eyebrow">{say('NAJMI HARDWARE / KUWAIT','نجمي هاردوير / الكويت')}</p><h1 id="home-title">{say('Your Rope Supplier in Kuwait.','مورد الحبال في الكويت.')}</h1><p className="im-hero-intro">{say('Find your diameter, length and colour. Get the exact specification and a quote from our team in Shuwaikh.','اختر القطر والطول واللون. تواصل مع فريقنا في الشويخ لتأكيد المواصفات والحصول على عرض سعر.')}</p><div className="im-hero-actions"><Link to="/shop" className="btn btn-primary">{say('Explore products','استكشف المنتجات')}<span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link><Link to="/find" className="im-hero-contact">{say('Find my rope','ساعدني في اختيار الحبل')}<span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></Link></div><div className="im-hero-footnote"><span className="im-status-dot" aria-hidden="true"/>{say('Retail enquiries & wholesale supply','استفسارات التجزئة وتوريد الجملة')}</div></div>
   <div className="im-hero-visual"><span className="im-visual-label">{say('THE CORDAGE COLLECTION','مجموعة الحبال')}</span>{hero?<><Link to={'/product/'+hero.id} aria-label={ar?(hero.nameAr||hero.name):hero.name} className="im-hero-product"><BrandedProductImage src={hero.imageUrl} alt={ar?(hero.nameAr||hero.name):hero.name} width="1200" height="1200" sizes="(max-width: 700px) 180px, (max-width: 1100px) 300px, 360px" fetchPriority="high" loading="eager"/></Link><Link to={'/product/'+hero.id} className="im-hero-caption"><div><small>{hero.metadata?.parentReference}</small><strong>{ar?(hero.nameAr||hero.name):hero.name}</strong></div><span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link></>:<div className="im-loading" role="status">{loading?say('Loading the catalogue…','جارٍ تحميل الكتالوج…'):say('Explore our catalogue','استكشف الكتالوج')}</div>}</div>
  </div></section>
  <div className="im-service-strip"><div className="im-wrap"><span>{say('Shuwaikh, Kuwait','الشويخ، الكويت')}</span><span>{say('Rope specialists since 2001','متخصصون في الحبال منذ ٢٠٠١')}</span><a href={'tel:'+BUSINESS_CONTACTS.owner.phone}><bdi dir="ltr">{BUSINESS_CONTACTS.owner.displayPhone}</bdi><span className="material-symbols-outlined" aria-hidden="true">call</span></a></div></div>
  {error&&<div className="im-wrap im-api-error" role="alert"><p>{say('We could not load the catalogue. Please try again.','تعذر تحميل الكتالوج. يرجى المحاولة مجدداً.')}</p><button className="btn btn-outline" onClick={()=>window.location.reload()}>{say('Try again','حاول مجدداً')}</button></div>}
  {!!families.length&&<section className="im-section im-wrap" aria-labelledby="families-title"><div className="im-section-heading"><div><p className="im-eyebrow">{say('START WITH THE PRODUCT','ابدأ بالمنتج')}</p><h2 id="families-title">{say('Find your range.','اختر مجموعتك.')}</h2></div><Link to="/shop" className="im-text-link">{say('View full catalogue','عرض الكتالوج الكامل')}<span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link></div><div className="im-family-grid">{families.map(f=><Link key={f.query} to={'/collections/'+f.query} className="im-family"><div className="im-family-image"><BrandedProductImage src={f.product!.imageUrl} width="600" height="600" sizes="(max-width: 700px) 105px, 140px" loading="lazy" alt={ar?(f.product!.nameAr||f.product!.name):f.product!.name}/></div><div><h3>{f.name}</h3><p>{f.sub}</p></div><span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link>)}</div><details className="im-finder" onToggle={e=>setFinderOpen(e.currentTarget.open)}><summary>{say('Already know your specification? Open the rope finder','تعرف المواصفات المطلوبة؟ افتح أداة اختيار الحبل')}</summary>{finderOpen&&<Suspense fallback={<p>{say('Loading finder…','جارٍ تحميل أداة الاختيار…')}</p>}><RopeFinder/></Suspense>}</details></section>}
  <section className="im-section im-featured" aria-labelledby="featured-title"><div className="im-wrap"><div className="im-section-heading"><div><p className="im-eyebrow">{say('FROM OUR CATALOGUE','من كتالوجنا')}</p><h2 id="featured-title">{say('A range built around your requirements.','منتجات تلائم احتياجاتك.')}</h2></div><p>{say('Choose your size. Request an exact quote.','اختر المقاس واطلب عرض سعر للمواصفات المطلوبة.')}</p></div>{loading?<div className="im-loading" role="status">{say('Loading products…','جارٍ تحميل المنتجات…')}</div>:<><div className="im-featured-motion"><CardSlideshowControl/></div><div className="product-card-grid im-featured-grid">{selected.map(product=><ProductCard key={product.id} product={product} onAdd={addCart}/>)}</div></>}<div className="im-section-end"><Link to="/shop" className="btn btn-outline">{say('Explore all products','استكشف جميع المنتجات')}<span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link></div></div></section>
  <section className="im-section im-wrap im-brand-story" aria-labelledby="brand-title"><div className="im-brand-copy"><p className="im-eyebrow">{say('STAR ROPE / OUR BRAND','ستار روب / علامتنا')}</p><h2 id="brand-title">{say('The people behind the rope.','تعرّف على من يصنع الحبال.')}</h2><p>{say('Explore STAR ROPE and the manufacturing story behind Najmi Hardware. For a specific application, our team can help you identify the product and documentation you need.','اكتشف علامة ستار روب وقصة التصنيع لدى نجمي هاردوير. يساعدك فريقنا في تحديد المنتج والوثائق المطلوبة لاستخدامك المحدد.')}</p><div className="im-inline-links"><Link to="/brands/star-rope" className="im-text-link">{say('Meet STAR ROPE','تعرّف على ستار روب')}<span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link><Link to="/manufacturing" className="im-text-link">{say('Our manufacturing','التصنيع لدينا')}</Link></div></div><div className="im-manufacturing-media"><ManufacturingVideo/></div></section>
  <section className="im-section im-wrap seo-directory"><h2>{say('Shop by product family','تسوق حسب نوع المنتج')}</h2><nav aria-label={say('Product collections','مجموعات المنتجات')}>{searchPages.collections.map(c=><Link key={c.slug} to={'/collections/'+c.slug}>{ar?c.ar:c.en}</Link>)}</nav><h2>{say('Practical buying guides','أدلة عملية للاختيار')}</h2><nav aria-label={say('Buying guides','أدلة الاختيار')}>{searchPages.guides.map(g=><Link key={g.slug} to={'/guides/'+g.slug}>{ar?g.ar:g.en}</Link>)}</nav></section>
  <section className="im-section im-order-guide"><div className="im-wrap"><div className="im-section-heading"><div><p className="im-eyebrow">{say('A CLEARER WAY TO ORDER','خطوات واضحة لطلبك')}</p><h2>{say('From specification to supply.','من المواصفات إلى التوريد.')}</h2></div><Link to="/wholesale" className="im-text-link">{say('Wholesale enquiries','استفسارات الجملة')}<span className="material-symbols-outlined im-direction" aria-hidden="true">arrow_forward</span></Link></div><ol>{[[say('Choose the specification','اختر المواصفات'),say('Select the product, measurement, length and colour that describe your requirement.','حدد المنتج والمقاس والطول واللون المناسب لاحتياجك.')],[say('Build your quote list','جهّز قائمة عرض السعر'),say('Add your selections and quantities to the quote basket, or enquire about a single product.','أضف الخيارات والكميات إلى سلة عروض الأسعار أو استفسر عن منتج واحد.')],[say('Confirm with our team','أكد التفاصيل مع فريقنا'),say('We confirm the exact item, availability and price. Approved retail items can use the regular cart.','نؤكد الصنف والتوفر والسعر. يمكن شراء الأصناف المعتمدة عبر سلة التجزئة.')]].map(([title,body],i)=><li key={title}><span className="im-step-number" aria-hidden="true">0{i+1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol></div></section>
  <section className="im-contact-band"><div className="im-wrap"><div><p className="im-eyebrow">{say('LET’S FIND THE RIGHT PRODUCT','لنجد المنتج المناسب')}</p><h2>{say('Have a specification in mind?','لديك مواصفات محددة؟')}</h2><p>{say('Send your product, dimensions and quantity to Nazmuddin.','أرسل اسم المنتج والأبعاد والكمية إلى ناظم الدين.')}</p></div><a className="btn btn-primary" href={generalQuoteUrl(ar)} target="_blank" rel="noopener noreferrer">{say('Request a quote','اطلب عرض سعر')}<span className="material-symbols-outlined" aria-hidden="true">arrow_outward</span></a></div></section>
 </div>;
}

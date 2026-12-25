import {useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import content from '../../content/search-pages.json';
import NotFoundPage from './NotFoundPage';

function RollCalculator({ar}:{ar:boolean}){
 const [pieces,setPieces]=useState('10');
 const [cut,setCut]=useState('300');
 const [length,setLength]=useState('10');
 const whole=(s:string)=>/^\d{1,7}$/.test(s)?Number(s):0;
 const count=whole(pieces),cm=whole(cut);
 const rollCm=/^\d{1,6}(?:\.\d{1,2})?$/.test(length)?Math.round(Number(length)*100):0;
 const perRoll=cm?Math.floor(rollCm/cm):0;
 const rolls=perRoll?Math.ceil(count/perRoll):0;
 const format=(n:number)=>n.toLocaleString(ar?'ar-KW':'en-KW');
 return <section className="roll-planner">
  <h2>{ar?'حاسبة اللفات':'Roll calculator'}</h2>
  <div className="roll-fields">
   <label>{ar?'عدد القطع':'Pieces'}<input type="number" min="1" max="9999999" value={pieces} onChange={e=>setPieces(e.target.value)}/></label>
   <label>{ar?'طول القطعة (سم)':'Cut length (cm)'}<input type="number" min="1" max="9999999" value={cut} onChange={e=>setCut(e.target.value)}/></label>
   <label>{ar?'طول اللفة (م)':'Roll length (m)'}<input type="number" min="0.01" max="999999.99" step="0.01" value={length} onChange={e=>setLength(e.target.value)}/></label>
  </div>
  <output aria-live="polite">{!count||!cm||!rollCm
   ?(ar?'أدخل عدداً صحيحاً موجباً للقطع والسنتيمترات، وطول اللفة بالمتر بمنزلتين عشريتين كحد أقصى.':'Enter positive whole pieces and centimetres, and metres to two decimal places.')
   :!perRoll?(ar?'طول القطعة أكبر من طول اللفة. اختر لفة أطول.':'One piece is longer than the roll. Choose a longer roll.')
   :<><strong>{ar?'عدد اللفات المطلوبة':'Rolls needed'} · {format(rolls)}</strong>
    <span>{ar?'قطع كاملة لكل لفة':'Full pieces per roll'} · {format(perRoll)}</span>
    <span>{ar?'إجمالي طول القطع (م)':'Total cut length (m)'} · {format(count*cm/100)}</span></>}</output>
 </section>;
}

export default function GuidePage(){
 const {guideSlug}=useParams(),{i18n}=useTranslation(),ar=i18n.language==='ar-KW';
 const guide=content.guides.find(g=>g.slug===guideSlug);
 if(!guide)return <NotFoundPage/>;
 const questions=guide.faq.map(q=>({name:ar?q.qAr:q.qEn,text:ar?q.aAr:q.aEn}));
 const schema={'@context':'https://schema.org','@type':'FAQPage',inLanguage:ar?'ar-KW':'en-KW',
  mainEntity:questions.map(({name,text})=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))};
 return <article className="im-wrap seo-guide">
  <script type="application/ld+json">{JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
  <p className="im-eyebrow">NAJMI / {ar?'دليل الاختيار':'BUYING GUIDE'}</p>
  <h1>{ar?guide.ar:guide.en}</h1>
  <p className="seo-guide-intro">{ar?guide.descriptionAr:guide.descriptionEn}</p>
  {guide.slug==='rope-ribbon-roll-calculator'&&<RollCalculator ar={ar}/>}
  {guide.sections.map(section=><section key={section.en}>
    <h2>{ar?section.ar:section.en}</h2><p>{ar?section.bodyAr:section.bodyEn}</p>
  </section>)}
  <section className="guide-questions"><h2>{ar?'أسئلة شائعة':'Frequently asked questions'}</h2>
   {questions.map(q=><details key={q.name}><summary>{q.name}</summary><p>{q.text}</p></details>)}
  </section>
  <aside className="seo-guide-cta">
   <h2>{ar?'جهّز طلبك':'Plan your order'}</h2>
   <Link className="btn btn-primary" to={'/collections/'+guide.collection}>{ar?'تصفح المنتجات ذات الصلة':'Explore related products'}</Link>
   <Link className="im-text-link" to="/bulk-quote">{ar?'طلب عرض سعر بالجملة':'Build a bulk quote'}</Link>
  </aside>
  <nav aria-label={ar?'أدلة أخرى':'More buying guides'}>
   {content.guides.filter(g=>g.slug!==guide.slug).map(g=><Link key={g.slug} to={'/guides/'+g.slug}>{ar?g.ar:g.en}</Link>)}
   <Link to="/find">{ar?'البحث عن حبل بالمقاس':'Find rope by size'}</Link>
   <Link to="/brands/star-rope">{ar?'حبال ستار روب':'STAR ROPE'}</Link>
   <Link to="/manufacturing">{ar?'من الألياف إلى اللفة':'From fibre to coil'}</Link>
   <Link to="/wholesale">{ar?'توريد بالجملة في الكويت':'Wholesale in Kuwait'}</Link>
  </nav>
 </article>;
}

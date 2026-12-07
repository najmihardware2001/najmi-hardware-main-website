import {useMemo,useSyncExternalStore} from 'react';
import {useTranslation} from 'react-i18next';
import ProductPage from './ProductPage';
import {api} from '../../services/api';
import {getDraftPreview,subscribeDraftPreview} from '../../services/erpPreviewBridge';

export default function ErpDraftPreviewPage(){
  const snapshot=useSyncExternalStore(subscribeDraftPreview,getDraftPreview,()=>null);
  const {i18n}=useTranslation();
  const product=useMemo(()=>snapshot?api.transformProduct(snapshot.payload.product):null,[snapshot]);
  if(!snapshot||!product)return <p role="status" style={{padding:'64px 24px',textAlign:'center'}}>{i18n.language==='ar-KW'?'المعاينة غير متاحة. حدّث المعاينة للمتابعة.':'Preview unavailable. Refresh the preview to continue.'}</p>;
  return <ProductPage key={snapshot.requestId} preview={{product,configuration:snapshot.payload.configuration,visuals:snapshot.payload.visuals}}/>;
}

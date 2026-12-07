import {useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import {connectPreview,sendPreviewContext,allowedErpOrigin,ERP_PREVIEW_PROTOCOL,clearDraftPreview} from '../services/erpPreviewBridge';
import {isDraftPreviewPath} from '../services/erpDraftPreview';
export default function ErpPreviewBridge(){
  const {pathname}=useLocation();
  useEffect(()=>{window.addEventListener('message',connectPreview);try{const origin=new URL(document.referrer).origin;if(window.parent!==window&&allowedErpOrigin(origin))window.parent.postMessage({protocol:ERP_PREVIEW_PROTOCOL,type:'READY'},origin)}catch{/* Direct public navigation has no ERP parent. */}return()=>window.removeEventListener('message',connectPreview)},[]);
  useEffect(()=>{if(!isDraftPreviewPath(pathname))clearDraftPreview();sendPreviewContext()},[pathname]);
  useEffect(()=>{window.addEventListener('pagehide',clearDraftPreview);return()=>window.removeEventListener('pagehide',clearDraftPreview)},[]);
  return null;
}

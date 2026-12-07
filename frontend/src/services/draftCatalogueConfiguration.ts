import {createCatalogueHandler} from '../../../cloudflare/catalogue.mjs';

export function draftCatalogueConfiguration(configuration:any,criteria:Record<string,unknown>){
  if(!configuration||!Array.isArray(configuration.specifications))return null;
  const id=String(configuration.parent_id);
  const reply=createCatalogueHandler({products:[{id}],configurations:{[id]:configuration},
    spec_configurations:{[id]:configuration.spec_configurations||{}},resolutions:{[id]:configuration.resolutions||{}}});
  return reply('/api/catalogue/resolve',new URLSearchParams(),'POST',{parent_id:id,criteria}).json;
}

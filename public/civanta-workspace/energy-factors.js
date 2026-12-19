// EPA eGRID2023 revision 2, total output CO2e rates in lb/MWh.
const energyGridReference=Object.freeze({AKGD:905.109,AKMS:522.400,AZNM:706.189,CAMX:429.983,ERCT:736.629,FRCC:784.785,HIMS:1133.294,HIOA:1498.947,MROE:1404.963,MROW:926.552,NEWE:543.178,NWPP:635.267,NYCW:865.744,NYLI:1189.333,NYUP:242.776,PRMS:1548.530,RFCE:599.170,RFCM:975.978,RFCW:916.054,RMPA:1042.539,SPNO:867.740,SPSO:875.567,SRMV:741.741,SRMW:1248.582,SRSO:846.007,SRTV:903.306,SRVC:596.326,'U.S.':770.884});
const energyReferences={
 ember:'https://ourworldindata.org/grapher/carbon-intensity-electricity',
 epa:'https://www.epa.gov/egrid/summary-data',
 canada:'https://www.canada.ca/en/environment-climate-change/services/climate-change/pricing-pollution-how-it-will-work/output-based-pricing-system/federal-greenhouse-gas-offset-system/emission-factors-reference-values.html',
 china:'https://www.mee.gov.cn/xxgk2018/xxgk/xxgk01/202512/t20251231_1139517.html',
 brazil:'https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/noticias/2024/02/fator-de-emissao-de-co2-na-geracao-de-energia-eletrica-no-brasil-em-2023-e-o-menor-em-12-anos',
 eea:'https://www.eea.europa.eu/en/analysis/indicators/greenhouse-gas-emission-intensity-of-1-1751032678/greenhouse-gas-emission-intensity-of-electricity-generation-country-level/',
 uk:'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026',
 eu:'https://eur-lex.europa.eu/eli/reg_del/2023/1185/oj',
 ipcc:'https://www.ipcc-nggip.iges.or.jp/public/2006gl/pdf/2_Volume2/V2_1_Ch1_Introduction.pdf',
 epaGas:'https://www.epa.gov/system/files/documents/2024-02/ghg-emission-factors-hub-2024.pdf',
 netl:'https://netl.doe.gov/projects/files/LifeCycleAnalysisofNaturalGasExtractionandPowerGenerationUS2020EmissionsProfile_012425.pdf',
 iea:'https://www.iea.org/reports/prospects-for-natural-gas-certification'
};
const provinceNames=['British Columbia','Alberta','Saskatchewan','Manitoba','Ontario','Quebec','New Brunswick','Nova Scotia','Prince Edward Island','Newfoundland and Labrador','Yukon','Northwest Territories','Nunavut'];
const electricityCatalog=[];
const gasCatalog=[];
function energyRecord(catalog,group,region,year,value,boundary,url,extra={}){
 catalog.push({group,region,year,value,boundary,url,...extra});
}
const addPower=(...args)=>energyRecord(electricityCatalog,...args);
const addGas=(...args)=>energyRecord(gasCatalog,...args);
for(const [region,years] of Object.entries(globalElectricityData)){
 for(const [year,value] of years) addPower('Global • Ember / Our World in Data',region,year,value,'Lifecycle generation mix (upstream, supply chain and manufacturing included); excludes delivery losses. Ember 2026, CC BY 4.0; processed by OWID.',energyReferences.ember,{source:2});
}
for(const [k,value] of Object.entries(energyGridReference)) addPower('United States • EPA eGRID','United States / '+k,2023,value*.45359237,'eGRID2023 revision 2: generation-only CO₂e; excludes upstream and transmission/distribution (T&D).',energyReferences.epa,{source:k==='U.S.'?2:1});
for(const [year,values] of [[2025,[15,490,670,1.4,38,1.7,350,700,350,18,70,190,820]],[2026,[18,438,631,2.5,59,1.9,234,581,234,17,74,420,800]]]){
 provinceNames.forEach((name,i)=>addPower('Canada • ECCC provincial grid','Canada / '+name,year,values[i],'Federal offset protocol electricity consumption intensity (applicable reporting year; includes delivered-grid effects, not full lifecycle). ECCC table '+(year===2025?'5.2':'5.3')+'.',energyReferences.canada,{source:1}));
}
const chinaPower={'National':530.6,'North China':636.1,'Northeast China':512.2,'East China':550,'Central China':527.1,'Northwest China':554.3,'Southern China':404.2,'Southwest China':247.2,'Beijing':555.4,'Tianjin':679.6,'Hebei':651.6,'Shanxi':663.4,'Inner Mongolia':647.9,'Liaoning':487.8,'Jilin':467.1,'Heilongjiang':522.9,'Shanghai':573.7,'Jiangsu':582.7,'Zhejiang':497.4,'Anhui':655.3,'Fujian':421.1,'Jiangxi':583.6,'Shandong':619.1,'Henan':589.7,'Hubei':404.4,'Hunan':497.6,'Guangdong':441.9,'Guangxi':447.6,'Hainan':364.8,'Chongqing':558.1,'Sichuan':156.4,'Guizhou':568.3,'Yunnan':133.3,'Shaanxi':633.5,'Gansu':447.1,'Qinghai':179.6,'Ningxia':618.7,'Xinjiang':602.1};
for(const [name,value] of Object.entries(chinaPower))addPower('China • MEE / NBS','China / '+name,2023,value,'Published average electricity CO₂ factor (CO₂ only, not all GHGs or full lifecycle); tables 1–3, announcement 47 of 2025.',energyReferences.china,{source:name==='National'?2:1});
addPower('Brazil • MCTI / SIN','Brazil / National interconnected system',2023,38.5,'Annual SIN generation CO₂ only (0.0385 t CO₂/MWh); not lifecycle.',energyReferences.brazil,{source:2});
const eeaNames=['Estonia','Poland','Cyprus','Czechia','Malta','Germany','Bulgaria','Netherlands','Ireland','Greece','Romania','Italy','EU-27','Slovenia','Spain','Hungary','Belgium','Croatia','Lithuania','Portugal','Denmark','Austria','Slovakia','Latvia','Luxembourg','France','Finland','Sweden'];
const eeaValues=[690,614,585,440,342,329,281,263,260,258,234,225,210,176,158,154,145,134,124,119,94,85,84,67,56,50,40,8];
eeaNames.forEach((name,i)=>addPower('Europe • EEA',name,2023,eeaValues[i],'EEA public electricity production GHG / gross generation, country chart; generation-only, not lifecycle.',energyReferences.eea,{source:2}));
addPower('United Kingdom • DESNZ','United Kingdom',2026,130.96,'DESNZ 2026 reporting factor, UK electricity generated, Scope 2; excludes WTT and T&D.',energyReferences.uk,{source:2});
addPower('United Kingdom • DESNZ','United Kingdom / delivered electricity',2026,(.13096+.01299+.03682+.00359)*1000,'DESNZ 2026 reporting factors: Scope 2 generation + T&D + WTT generation + WTT T&D. Fuel-cycle and delivery estimate; not infrastructure lifecycle.',energyReferences.uk,{source:2,complete:true});
addGas('European Union • RFNBO default','EU regulatory default',2023,66,'Lifecycle natural gas default, 2023/1185 Annex (published total; upstream 9.7, combustion 56.2, rounding). Regulatory default, not country-specific supply.',energyReferences.eu,{basis:'LHV',source:2,complete:true});
addGas('United Kingdom • DESNZ','UK natural gas (net CV)',2026,(.20199+.03347)*1000/3.6,'Combustion + well-to-tank (0.20199 + 0.03347 kg CO₂e/kWh net CV). DESNZ 2026 flat file IDs 1_100_1004_7_1 / 11_100_1004_7_1.',energyReferences.uk,{basis:'LHV',source:2,complete:true});
addGas('United Kingdom • DESNZ','UK natural gas (gross CV)',2026,(.18231+.03021)*1000/3.6,'Combustion + well-to-tank (0.18231 + 0.03021 kg CO₂e/kWh gross CV). DESNZ 2026 flat file IDs 1_100_1004_6_1 / 11_100_1004_6_1.',energyReferences.uk,{basis:'HHV',source:2,complete:true});
addGas('United States • EPA','US natural gas, stationary combustion',2024,(53060+1*28+.1*265)/1055.05585262,'EPA table 1: 53.06 kg CO₂, 1 g CH₄, 0.1 g N₂O/MMBtu HHV; AR5 GWP100 28/265. Combustion only; upstream not included.',energyReferences.epaGas,{basis:'HHV',source:2});
// NETL 2020 profile, Exhibit ES-3, production through distribution, AR6 GWP100, HHV.
// Combine with EPA stationary combustion CH4/N2O using AR6 fossil CH4=29.8 and N2O=273.
const usCombustionAR6=(53060+29.8+.1*273)/1055.05585262;
const netlDelivery={'Southwest':10.4,'Southeast':11,'Midwest':9.7,'Northeast':7.3,'Rocky Mountain':12.5,'Pacific':12.3,'U.S. average':8.8};
for(const [region,upstream] of Object.entries(netlDelivery))addGas('United States • NETL regional supply','United States / '+region,2020,usCombustionAR6+upstream,'NETL 2020 emissions profile (published 2025), Exhibit ES-3, production through distribution '+upstream+' g CO₂e/MJ HHV; plus EPA 2024 stationary combustion, AR6 GWP100 (CH₄ 29.8, N₂O 273). EPA source: '+energyReferences.epaGas,energyReferences.netl,{basis:'HHV',source:region==='U.S. average'?2:1,complete:true});
addGas('Global • IPCC','Global natural gas Tier 1',2006,56.1,'IPCC table 1.4: 56,100 kg CO₂/TJ; CO₂ combustion only; excludes methane, N₂O and upstream. Not a regional supply factor.',energyReferences.ipcc,{basis:'LHV',source:2});
const canadaMarket=[1966,1962,1920,1915,1921,1926,1919,1919,1919,1919,1966,1966,1966];
const canadaRaw=[2162,2112,2441,2401,2401,null,2401,2494,null,2260,2401,2466,null];
provinceNames.forEach((name,i)=>{
 for(const [kind,val] of [['Marketable',canadaMarket[i]],['Non-marketable',canadaRaw[i]]]){
  if(val!=null)addGas('Canada • ECCC provincial gas','Canada / '+name+' / '+kind,2026,val,'ECCC table 1.3, g CO₂/m³. CO₂ combustion only; divide by documented MJ/m³ on chosen basis; upstream and other GHGs excluded.',energyReferences.canada,{volume:true,source:1});
 }
});
const gasDirectories=[
 ['United States • NETL supply-chain LCA',energyReferences.netl],
 ['Canada • Fuel LCA Model','https://www.canada.ca/en/environment-climate-change/services/managing-pollution/fuel-life-cycle-assessment-model.html'],
 ['Brazil • National inventory / SIRENE','https://sirene.mcti.gov.br/'],
 ['China • MEE national inventory','https://www.mee.gov.cn/'],
 ['EU • JEC well-to-tank','https://joint-research-centre.ec.europa.eu/welcome-jec-website/jec-activities/well-wheels-analyses_en'],
 ['Global • IEA gas supply / methane',energyReferences.iea]
];
// Only apply a reference on explicit user action. No inferred factors for missing regions.
function applyEnergyReference(v,kind,record,{cv,basis,upstream=0,upstreamRef='',ack=false}={}){
 if(!record||!Number.isFinite(record.value)||record.value<0)return false;
 let value=record.value,detail=record.boundary;
 if(kind==='gas'){
  if(record.volume){
   if(!Number.isFinite(cv)||cv<=0||!['LHV','HHV'].includes(basis))return false;
   value/=cv;detail+=' Converted using '+cv+' MJ/m³ ('+basis+').';
  } else basis=record.basis;
  if(!Number.isFinite(upstream)||upstream<0||(!record.complete&&!ack))return false;
  if(record.complete&&upstream!==0)return false;
  if(upstream>0&&!upstreamRef.trim())return false;
  detail+=' Activity must use '+basis+'. '+(!record.complete?(upstream>0?'Added upstream/other missing emissions: '+upstream+' g CO₂e/MJ; '+upstreamRef+'.':'Partial factor accepted; missing lifecycle emissions must be accounted for separately.'):'');
  v.gasfactor=value+upstream;v.gasBasis=basis;v.gasRegion=record.region;v.gasSource=record.source;v.gasReference=record.group+' | '+record.year+' | '+detail+' '+record.url;
 }else{
  if(!record.boundary.startsWith('Lifecycle')&&!ack)return false;
  v.grid=value;v.powerRegion=record.region;v.powerSource=record.source;v.powerReference=record.group+' | '+record.year+' | '+detail+' '+record.url;
 }
 return true;
}
function installEnergyFactorPicker(v,refresh,dairySection=null){
 for(const kind of ['power','gas']){
  const section=dairySection||document.querySelector('#inventoryStages [data-key="'+(kind==='power'?'powerRegion':'gasRegion')+'"]')?.closest('.inventory-section');
  if(!section)continue;
  const power=kind==='power',catalog=power?electricityCatalog:gasCatalog,unit=power?'g CO₂e/kWh':'g CO₂e/MJ';
  const panel=document.createElement('div');panel.className='energy-factor-picker';
  panel.innerHTML='<strong>Published '+(power?'electricity':'natural gas')+' factors</strong><p class="small muted">Choose a source, then search for a location or year. Published factors have different emissions boundaries. For regulatory calculations, verify the applicable method.</p><div class="grid"><label class="field"><span class="label">Dataset / region</span><select data-picker="group"></select></label><label class="field"><span class="label">Filter location or year</span><input data-picker="search" type="search" placeholder="e.g. Ontario, Brazil, 2025"></label><label class="field"><span class="label">Published reference</span><select data-picker="record"></select></label></div><p data-picker="detail" class="small muted" aria-live="polite"></p><a data-picker="link" target="_blank" rel="noopener noreferrer" hidden>Original source</a><div data-picker="gas-options" hidden><div class="grid" data-picker="volume" hidden><label class="field"><span class="label">Gas heating value (MJ/m³)</span><input type="number" min="0" step="any" data-picker="cv"></label><label class="field"><span class="label">Heating value basis</span><select data-picker="basis"><option value="">Select</option><option>LHV</option><option>HHV</option></select></label></div><div class="grid" data-picker="upstream"><label class="field"><span class="label">Additional upstream / missing emissions (g CO₂e/MJ)</span><input type="number" min="0" step="any" value="0" data-picker="add"></label><label class="field"><span class="label">Additional factor reference and boundary</span><input type="text" data-picker="add-ref" placeholder="Document source and same heating basis"></label></div></div><label data-picker="ack-label" hidden><input type="checkbox" data-picker="ack"> I understand this reference has a partial boundary; account for omitted emissions separately.</label><p><button type="button" class="secondary" data-picker="apply" disabled>Apply selected factor</button></p><p class="small muted">Existing values are never overwritten until Apply is clicked. You may enter a supplier or facility-specific factor above instead.</p>';
  const q=name=>panel.querySelector('[data-picker="'+name+'"]');
  const option=(select,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);};
  option(q('group'),'','All datasets');for(const group of new Set(catalog.map(r=>r.group)))option(q('group'),group,group);
  if(power)q('group').value='Global • Ember / Our World in Data';
  function selected(){return q('record').value===''?null:catalog[Number(q('record').value)];}
  function choices(){
   q('record').replaceChildren();option(q('record'),'','Choose location and year');
   const filter=q('search').value.trim().toLowerCase();
   catalog.forEach((r,i)=>{if((!q('group').value||q('group').value===r.group)&&(!filter||(r.region+' '+r.year+' '+r.group).toLowerCase().includes(filter)))option(q('record'),i,r.region+' — '+r.year+' — '+r.value.toFixed(2)+(r.volume?' g CO₂/m³':(r.boundary.includes('CO₂ only')||r.boundary.includes('CO₂ combustion only')?' '+unit.replace('CO₂e','CO₂'):' '+unit))+(r.basis?' '+r.basis:''));});
   update();
  }
  function update(){
   const r=selected();q('ack').checked=false;q('apply').disabled=!r;
   q('detail').textContent=r?r.boundary+(r.basis?' Match activity basis: '+r.basis+'.':''):'Select a published reference to see its boundary.';
   q('link').hidden=!r;if(r)q('link').href=r.url;
   q('gas-options').hidden=power||!r||r.complete;
   q('volume').hidden=!r?.volume;q('upstream').hidden=power||!r||r.complete;
   q('ack-label').hidden=!r||(power?r.boundary.startsWith('Lifecycle'):r.complete);
   q('cv').value='';q('basis').value='';q('add').value='0';q('add-ref').value='';
  }
  q('group').onchange=choices;q('search').oninput=choices;q('record').onchange=update;
  q('apply').onclick=()=>{
   const ok=applyEnergyReference(v,kind,selected(),{cv:Number(q('cv').value),basis:q('basis').value,upstream:Number(q('add').value),upstreamRef:q('add-ref').value,ack:q('ack').checked});
   if(ok){
    if(dairySection&&kind==='gas'&&v.gasBasis==='HHV'){
     v.gasfactor/=.903;v.gasReference+=' Converted HHV factor to LHV using dairy model LHV/HHV=0.903.';v.gasBasis='LHV';
    }
    refresh();
   }else q('detail').textContent='Confirm the partial boundary, enter the required heating value/basis (if applicable), and provide a reference for any positive additional emissions.';
  };
  if(!power){
   const links=document.createElement('details');const title=document.createElement('summary');title.textContent='Additional regional gas supply sources (manual factor entry)';links.append(title);
   const p=document.createElement('p');p.className='small muted';p.textContent='Gas supply often crosses borders. Use a documented supplier, basin or import-route factor rather than assuming the facility country determines the upstream CI.';links.append(p);
   const list=document.createElement('ul');for(const [label,url] of gasDirectories){const li=document.createElement('li'),a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);list.append(li);}links.append(list);panel.append(links);
  }
  choices();section.append(panel);
 }
}

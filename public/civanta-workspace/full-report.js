/* Formula model for the full CIVanta workbook. Cell references are assigned by row key. */
function buildFullCivantaReport(run) {
 const {plant, baseline:b, settings, inputs, allocation:a, controls, labels, target, finance, credit} = run;
 const farm = b.kind === 'dairy';
 const esaf = isEsaf(b.path);
 const screeningLcfs = hasScreeningLcfs(b.path.fuel);
 const legacy = !farm && inputs._mode === 'legacy';
 const mode = farm || legacy ? 'none' : a.method;
 const ciUnit = 'g CO₂e/MJ';
 const empty = 'Needs inputs';
 const sheets = {};
 const refs = {};
 const col = index => String.fromCharCode(65 + index);
 const ref = (sheet,key,index=1) => "'" + sheet + "'!" + col(index) + refs[sheet][key];
 const formula = (expression, result) => cvFormula(expression, result);
 const cache = (value, fallback='') => Number.isFinite(value) ? value : fallback;
 const status = value => value == null ? 'Not provided' : 'Provided';
 const add = (name, key, values, styles={}) => {
  const sheet = sheets[name];
  if (key && Object.hasOwn(refs[name],key)) throw new Error('Duplicate workbook row key: '+name+'/'+key);
  const number = sheet.rows.push({cells:values,styles});
  if (key) refs[name][key] = number;
  return number;
 };
 const widths = {
  'Copyright & Data Protection':[35,105],
  'Baseline Manure':[36,21,23,23,22,22,24,24],
  'Calculation':[49,24,18,31,23,24,26,63,24],
  'Inputs':[52,25,29,65],
  'Emission factors':[44,24,26,68],
  'Global factor library':[53,23,25,70,68],
  'Keys':[38,95],
  'Optimization scenarios':[46,22,19,19,19,18,18,18,20,22,22,20,20,23],
  'Sensitivity analysis':[32,20,20,20,20,20],
  'Economic analysis':[46,24,18,19,19,19,19,21,21,21,22,22,18],
  'Regulatory credits':[38,25,24,57],
  'Sources & methods':[40,66,55,60],
  'Co-product allocation':[39,31,25,25,26,22,22,61]
 };
 const dated = new Date().toISOString().slice(0,10);
 const title = (name, heading, headers) => {
  sheets[name] = {name, rows:[], widths:widths[name]};
  refs[name] = {};
  const bannerSpan = Math.min(6,widths[name].length);
  const banner = (text, style, height) => {
   const row = add(name,null,[text],{0:style});
   Object.assign(sheets[name].rows[row-1],{span:bannerSpan,height});
  };
  banner(null,73,76);
  banner(plant,74,26);
  banner(name+' / '+b.path.name,75,27);
  banner('Exported '+dated+' · globalbioenergywatch.org',76,21);
  banner(heading,77,34);
  banner('CIVanta scenario workspace · Indicative screening result',72,24);
  banner('© '+new Date().getFullYear()+' Global Bioenergy Watch · Confidential when containing private data · See Copyright & Data Protection',72,34);
  section(name,name === 'Calculation' ? 'Results · fuel CI after selected allocation' : '01   '+heading);
  add(name,null,headers,Object.fromEntries(headers.map((_,i)=>[i,1])));
 };
 const section = (name,heading) => {
  const row = add(name,null,[heading],{0:71});
  Object.assign(sheets[name].rows[row-1],{span:widths[name].length,height:25});
  return row;
 };
 const input = (name,key,label,value,unit,note) => add(name,key,[label,value??null,unit,note??(name===I&&value!=null&&inputs._filled?.[key]===value?'Illustrative example value':status(value))],{1:2});
 const linked = (name,key,label,expr,value,unit,note) =>
  add(name,key,[label,formula(expr,value),unit,note],{1:4});

 const I = 'Inputs', F = 'Emission factors', C = 'Calculation', A = 'Co-product allocation';
 const O = 'Optimization scenarios', S = 'Sensitivity analysis', E = 'Economic analysis', R = 'Regulatory credits';
 const G = 'Global factor library', K = 'Keys', M = 'Sources & methods', P = 'Copyright & Data Protection', B = 'Baseline Manure';
 const i = key => ref(I,key), f = key => ref(F,key), c = (key,index) => ref(C,key,index);
 const setting = key => ref(I,'setting:'+key);
 const al = (key,index) => ref(A,key,index), opt = (key,index) => ref(O,key,index), e = key => ref(E,key), r = key => ref(R,key);
 const simple = ['Item','Value','Unit','Source / status'];

 title(I,'Facility inventory and run settings',simple);
 input(I,'plant','Plant name',plant);
 add(I,null,['Pathway',b.path.id,'',b.kind === 'dairy' ? 'Dairy RNG farm model' : legacy ? 'Legacy combined' : 'Detailed stage inventory']);
 add(I,null,['Fuel / feedstock / technology',[b.path.group,b.path.feedstock,b.path.technology].join(' / ')]);
 add(I,null,['Input origin',inputs._example ? inputs._filled ? 'Includes illustrative example values, marked below' : 'Includes illustrative data loaded in the form' : 'Facility entries or documented values']);
 const groups = farm ? run.dairySections : [
  ['Production',['volume','lhv']],
  ['Upstream inventory',esaf?esafUpstreamKeys:[legacy?'fixed':'upstream','upMethod','cropYield','feedRate',...upstreamMaterials.flatMap(([k])=>[k,k+'Ef'])]],
  ['Feedstock transportation',['km','kg',...upstreamLegs.flat()]],
  ['Process energy',['ng','kwh',...energyMeta,...(esaf?esafPowerKeys:[])]],
  ['Chemicals & fugitives',downstreamGroups[0][2].flat()],
  ['Fuel distribution',downstreamGroups[1][2].flat()],
  ['End use',esaf?esafEndKeys:['exhaustVehicle',...downstreamGroups[2][2].flat()]]
 ];
 for (const [heading,keys] of groups) {
  section(I,heading);
  for (const key of keys) {
   if (key === 'lhv' && !run.measuredLhv) continue;
   const value = legacy && ['chemicals','distribution','endUse'].includes(key) ? null : inputs[key];
   const [label,unit] = run.fieldLabels[key] || inventoryDetails.find(row=>row[0]===key)?.slice(1) || [key,''];
   input(I,key,esaf&&key==='kwh'?'Synthesis, upgrading & auxiliary electricity':label,value,key==='volume'?b.unit+'/year':esaf&&key==='kwh'?'kWh/MJ e-SAF':unit,key==='exhaustVehicle'?exhaustVehicles.slice(1).map((name,j)=>(j+1)+' = '+name).join('; '):undefined);
   if(key==='exhaustVehicle') add(I,null,['Selected application',formula('IFERROR(CHOOSE('+i(key)+','+exhaustVehicles.slice(1).map(name=>'"'+name+'"').join(',')+'),"Not selected")',exhaustVehicles[value]||'Not selected')]);
  }
 }
 if(!farm&&!legacy){
  section(I,'Historical direct CI entries · retained only when activity inputs are blank');
  for(const [label,key] of downstreamGroups) input(I,key,label,inputs[key],'g CO₂e/MJ','Historical input; superseded by activity inputs');
 }
 section(I,'Scenario settings');
 controls.forEach(key => input(I,'setting:'+key,labels[key],settings[key],'%'));
 input(I,'target','CI target',target,ciUnit);

 title(F,'Applied factors used in live calculation formulas',simple);
 if (farm) {
  for (const [key,label,value,unit] of [
   ['year','Days in reporting-year basis',365,'days/year'],
   ['mmbtu','Energy conversion',1055.05585,'MJ/MMBtu'],
   ['delivered','Delivered gas LHV/HHV',930/1030,'ratio'],
   ['ngBasis','Process natural gas LHV/HHV',.903,'ratio'],
   ['gasfactor','Process natural gas factor',inputs.gasfactor??63,'g CO₂e/MJ LHV'],
   ['ch4Gwp','Methane warming potential',25,'g CO₂e/g CH₄'],
   ['ch4Mass','Methane density at LOP reference conditions',.68,'kg/m³'],
   ['ch4Scf','Methane mass at standard conditions',.0192,'kg/scf'],
   ['flareSlip','Flare slip',.02,'fraction'],
   ['dieselFactor','Diesel factor',12308,'g CO₂e/US gal'],
   ['pipeFactor','Pipeline delivery factor',.0038875,'g CO₂e/MJ-mile']
  ]) input(F,key,label,value,unit,key==='gasfactor'?(inputs.gasReference||'CIVanta dairy screening default / manual entry'):'CIVanta dairy screening model constant');
  linked(F,'grid','Grid factor',i('grid'),inputs.grid,'g CO₂e/kWh',inputs.powerReference||'Farm input');
 } else {
  if (run.measuredLhv) linked(F,'energy','Fuel energy per unit',i('lhv'),b.path.energy,'MJ/'+b.unit,run.energySource);
  else input(F,'energy','Fuel energy per unit',b.path.energy,'MJ/'+b.unit,run.energySource);
  for (const [key,label,unit,active] of [
   ['gasfactor','Natural gas emission factor','g CO₂e/MJ gas',inputs.ng>0],
   ['grid','Grid emissions factor','g CO₂e/kWh',(esaf?esafPower(inputs):inputs.kwh)>0],
   ['truckfactor','Truck freight emissions factor','g CO₂e/t-km',inputs.km>0&&inputs.kg>0]
  ]) input(F,key,label,inputs[key],unit,active?'Applied facility factor':inputs[key]==null?'Not required for this run':'Entered; activity is zero');
  input(F,'railReduction','Screening rail reduction at 100%',.78,'fraction','CIVanta optimizer coefficient');
 }

 if (farm) {
  title(B,'Category-specific baseline manure methane · screening',['Livestock category','Population (head)','VS (kg/head/day)','B₀ (m³ CH₄/kg VS)','Anaerobic share (%)','MCF (fraction)','Baseline CH₄ (t)','Eligible screening CH₄ (t)']);
  const categories = [
   ['Milking dairy cows','cows','vs','bo','storage','mcf'],
   ['Non-milking dairy cows','dry','dryvs','drybo','dryStorage','dryMcf'],
   ['Heifers','heifers','heifervs','heiferbo','heiferStorage','heiferMcf'],
   ['Other cattle','other','othervs','otherbo','otherStorage','otherMcf']
  ];
  for (const [index,[label,...keys]] of categories.entries()) {
   const values=keys.map(key=>inputs[key]??0);
   const tonnes=values.reduce((product,value)=>product*value,1)/100*inputs.months/12*365*.68/1000;
   const row=add(B,'herd'+index,[label,...keys.map((key,j)=>formula(i(key),values[j])),null,null],{1:4,2:4,3:4,4:4,5:4,6:4,7:4});
   sheets[B].rows[row-1].cells[6]=formula('PRODUCT(B'+row+':F'+row+')/100*'+i('months')+'/12*'+f('year')+'*'+f('ch4Mass')+'/1000',tonnes);
   sheets[B].rows[row-1].cells[7]=formula(index<3?'G'+row:'0',index<3?tonnes:0);
  }
  const first=refs[B].herd0,last=refs[B].herd3;
  const totals=categories.map(([, ...keys])=>keys.map(key=>inputs[key]??0).reduce((product,value)=>product*value,1)/100*inputs.months/12*365*.68/1000);
  add(B,'eligible',['Total baseline methane',null,null,null,null,null,formula('SUM(G'+first+':G'+last+')',totals.reduce((x,y)=>x+y,0)),formula('SUM(H'+first+':H'+last+')',totals.slice(0,3).reduce((x,y)=>x+y,0))],{6:4,7:4});
  section(B,'Method and limitations');
  add(B,null,['Screening only','Uses documented category-specific MCFs and average reporting days. Not the monthly CARB LOP degradation method.'],{});
  add(B,null,['Other cattle','Excluded from dairy avoided methane credit; confirm applicable pathway eligibility.']);
  add(B,null,['Inputs','Edit herd inputs in the Inputs worksheet; this table recalculates.']);
 }
 title(C,'Lifecycle inventory · gross, allocated and scenario contributions',
  ['Result','Value','Unit','Method / status']);
 const annual = farm ? b.energyMj*12/inputs.months : b.energyMj;
 const energyRefs = farm ? [i('injected'),f('mmbtu'),f('delivered'),i('months')] : [i('volume'),f('energy')];
 linked(C,'energy','Annual fuel energy',farm
  ? 'IF(AND('+energyRefs[0]+'>0,'+energyRefs[3]+'>=1,'+energyRefs[3]+'<=12),'+energyRefs.slice(0,3).join('*')+'*12/'+energyRefs[3]+',"")'
  : 'IF(AND('+energyRefs[0]+'>0,'+energyRefs[1]+'>0),'+energyRefs.join('*')+',"")',annual,'MJ/year',farm?'Annualized from reporting months':'Volume × fuel energy per unit');
 // Reserve summary addresses before creating worksheet references.
 for (const [key,label] of [['baseline','Total baseline CI'],['scenario','Selected scenario CI'],['reduction','CI reduction'],
  ['gross','Gross positive attributed emissions'],['credits','Signed credits and negative contributions']]) add(C,key,[label],{0:6});

 title(A,'Shared stage allocation and reconciliation', ['Item','Value / treatment','Dry mass / gross CI','LHV / applied share','Net price / attributed CI','Energy / delta','Sales','Notes']);
 input(A,'method','Selected method',allocationMethods[mode],null,farm?'Dairy RNG uses its own methane baseline':legacy?'Legacy combined inventory':'Select one method');
 input(A,'context','Study context',!farm&&!legacy?allocationContexts[a.context]:null);
 input(A,'class','Co-product classification',!farm&&!legacy?a.classification:null);
 input(A,'confirmed','Gross inventory confirmed',!farm&&!legacy?a.confirmed:null);
 input(A,'mass','Main fuel dry mass',!farm&&!legacy?a.fuelMass:null,'kg/year');
 input(A,'price','Main fuel net price',!farm&&!legacy?a.fuelPrice:null,'USD/kg');
 input(A,'avoided','Documented displacement credit',!farm&&!legacy?a.avoided:null,ciUnit);
 input(A,'evidence','Displaced product and source',!farm&&!legacy?a.evidence:null);
 for (const [key,label] of [['energyShare','Fuel energy share'],['massShare','Fuel mass share'],['economicShare','Fuel economic share'],
  ['factor','Applied fuel share'],['qa','Method and data QA'],['shared','Shared gross emissions'],['adjustment','Baseline CI adjustment'],
  ['reconcile','Calculation reconciliation']]) add(A,key,[label],{0:6});
 section(A,'Product outputs and market data');
 add(A,null,['Co-product','Included','Dry mass (kg/year)','LHV (MJ/kg)','Net price (USD/kg)','Energy (MJ/year)','Net sales (USD/year)'],{0:1,1:1,2:1,3:1,4:1,5:1,6:1});
 const products = Array.from({length:4},(_,j) => !farm&&!legacy ? a.products[j]||{} : {});
 for (const [j,p] of products.entries()) {
  const used = ['name','mass','lhv','price'].some(key => p[key]!=null && p[key]!=='');
  const row = add(A,'product'+j,[p.name||null,used,p.mass??null,p.lhv??null,p.price??null],{0:2,1:2,2:2,3:2,4:2,5:4,6:4});
  sheets[A].rows[row-1].cells.push(
   formula('IF(AND(B'+row+',COUNT(C'+row+':D'+row+')=2,C'+row+'>0,D'+row+'>0),C'+row+'*D'+row+',"")',used&&p.mass>0&&p.lhv>0?p.mass*p.lhv:''),
   formula('IF(AND(B'+row+',ISNUMBER(C'+row+'),ISNUMBER(E'+row+'),C'+row+'>0,E'+row+'>=0),C'+row+'*E'+row+',"")',used&&p.mass>0&&p.price>=0?p.mass*p.price:'')
  );
 }
 section(A,'Stage-specific burdens');
 add(A,null,['Stage','Treatment','Gross CI','Fuel share','Attributed CI','Adjustment','', 'Notes'],{0:1,1:1,2:1,3:1,4:1,5:1,6:1,7:1});
 const sharedKeys = farm || legacy ? [] : sharedStages;
 for (const key of [...(farm?Object.keys(b.parts):[...sharedStages,'Fuel distribution','End use',...(esaf?['Feedstock-derived process CO₂','Captured carbon uptake']:[])])]) {
  const shared = sharedKeys.includes(key) && a.scope.includes(key);
  add(A,key,[key,shared?'Shared':'Fuel-only',null,null,null,null,null,sharedKeys.includes(key)?'Choose Shared only with a documented gross inventory.':'Fuel-specific or separate pathway accounting.'],{1:sharedKeys.includes(key)?2:0,2:4,3:69,4:4,5:4});
 }

 // Contribution formulas use applied factors and original activity once.
 const t = key => 'ISNUMBER('+i(key)+')';
 const optional = key => 'IF(AND('+t(key)+(legacy?'':','+i(key)+'>=0')+'),'+i(key)+',"")';
 const usedFactor = (key, factor) => 'IF(AND('+t(key)+','+i(key)+'=0),0,IF(AND('+t(key)+',ISNUMBER('+f(factor)+'),'+i(key)+'>=0,'+f(factor)+'>=0),'+i(key)+'*'+f(factor)+',""))';
 const transport = 'IF(AND('+t('kg')+','+t('km')+','+i('kg')+'>=0,'+i('km')+'>=0),IF(OR('+i('kg')+'=0,'+i('km')+'=0),0,IF(AND(ISNUMBER('+f('truckfactor')+'),'+f('truckfactor')+'>=0),'+i('kg')+'*'+i('km')+'*'+f('truckfactor')+'/1000,"")),"")';
 // Excel mirrors downstreamStage: blank stage is omitted, partial/invalid groups block CI.
 const downstreamKeys=index=>downstreamGroups[index][2].flat().concat(index===2?['exhaustVehicle']:[]);
 const present=key=>'NOT(ISBLANK('+i(key)+'))';
 const valid=key=>'AND(ISNUMBER('+i(key)+'),'+i(key)+'>=0)';
 const any=keys=>'OR('+keys.map(present).join(',')+')';
 const complete=keys=>'AND('+keys.map(valid).join(',')+')';
 const esafPowerExpr=()=> '('+i('esafH2Kg')+'*'+i('esafH2Power')+'+'+i('esafCo2Kg')+'*'+i('esafCo2Power')+'+'+i('kwh')+')';
 const esafSourceValid=()=> 'AND('+esafTextKeys.map(k=>'LEN(TRIM('+i(k)+'))>0').join(',')+','+i('esafH2Kg')+'>0,'+i('esafCo2Kg')+'>0)';
 const esafAvailable=()=> 'MAX(0,'+i('esafCo2Kg')+'*1000-'+i('esafCoproductCo2')+')';
 const esafEvidence=()=> 'AND(ISTEXT('+i('esafCreditEvidence')+'),LEN(TRIM('+i('esafCreditEvidence')+'))>0)';
 const esafEndValid=()=> 'AND('+complete(['esafCombustion','esafProcessCo2','esafCoproductCo2','esafNonCo2','esafCarbonSource','esafCarbonMode'])+','+i('esafCombustion')+'>0,ABS('+i('esafCo2Kg')+'*1000-'+i('esafCombustion')+'-'+i('esafProcessCo2')+'-'+i('esafCoproductCo2')+')<='+esafCarbonBalanceTolerance+',OR('+[1,2,3,4].map(n=>i('esafCarbonSource')+'='+n).join(',')+'),OR('+i('esafCarbonMode')+'=1,AND('+i('esafCarbonMode')+'=2,'+i('esafCarbonSource')+'=1,'+esafEvidence()+'),AND('+i('esafCarbonMode')+'=3,'+i('esafCarbonSource')+'<=3,'+esafEvidence()+','+valid('esafCredit')+','+i('esafCredit')+'<=MIN('+esafAvailable()+','+i('esafCombustion')+'))))';
 const esafUpstreamExpr=()=> 'IF(AND('+complete(['esafH2Kg','esafH2Ef','esafCo2Kg','esafCo2Ef','upstream'])+','+esafSourceValid()+'),'+i('esafH2Kg')+'*'+i('esafH2Ef')+'+'+i('esafCo2Kg')+'*'+i('esafCo2Ef')+'+'+i('upstream')+',"")';
 const esafElectricityExpr=()=> 'IF(AND('+complete(['esafH2Kg','esafH2Power','esafCo2Kg','esafCo2Power','kwh'])+',ISNUMBER('+f('grid')+'),'+f('grid')+'>=0),'+esafPowerExpr()+'*'+f('grid')+',"")';
 const esafEndExpr=()=> 'IF('+esafEndValid()+','+i('esafCombustion')+'+'+i('esafNonCo2')+',"")';
 const esafProcessExpr=()=> 'IF('+esafEndValid()+','+i('esafProcessCo2')+',"")';
 const esafCreditExpr=()=> 'IF('+esafEndValid()+',IF('+i('esafCarbonMode')+'=1,0,IF('+i('esafCarbonMode')+'=2,-MIN('+esafAvailable()+','+i('esafCombustion')+'+'+i('esafProcessCo2')+'),-'+i('esafCredit')+')),"")';
 const freightExpr=()=> 'IF('+any(upstreamLegs.flat())+','+upstreamLegs.map(keys=>'IF('+any(keys)+','+i(keys[1])+'*'+i(keys[2])+'/1000,0)').join('+')+','+i('kg')+'*'+i('km')+'/1000)';
 const stageValid=index=>{
  if(esaf&&index===2)return esafEndValid();
  const groups=downstreamGroups[index][2],old=downstreamGroups[index][1];
  const oldValid='OR(ISBLANK('+i(old)+'),'+valid(old)+')';
  const active=index===2?'AND('+complete(downstreamKeys(index))+','+i('exhaustVehicle')+'>=1,'+i('exhaustVehicle')+'<='+ (exhaustVehicles.length-1)+',INT('+i('exhaustVehicle')+')='+i('exhaustVehicle')+','+i('exhaustEnergy')+'>0)'
   :'AND('+groups.map(keys=>'OR(NOT('+any(keys)+'),'+complete(keys)+')').join(',')+')';
  return 'IF('+any(downstreamKeys(index))+','+active+','+oldValid+')';
 };
 const downstreamExpr=index=>{
  const [label,old,groups]=downstreamGroups[index];
  const result=index===2?'('+i('exhaustFossilCo2')+'+'+i('exhaustCh4')+'*'+i('exhaustCh4Gwp')+'+'+i('exhaustN2o')+'*'+i('exhaustN2oGwp')+')/'+i('exhaustEnergy')
   :groups.map(keys=>'IF('+any(keys)+','+keys.map(i).join('*')+(index===1?'/1000':keys.length===1?'*1000':'')+',0)').join('+');
  return 'IF('+stageValid(index)+',IF('+any(downstreamKeys(index))+','+result+','+optional(old)+'),"")';
 };
 const upstreamExpr=()=>{
  const method=i('upMethod'),rate=i('feedRate'),yieldRef=i('cropYield');
  const calc=(items,field)=>{
   const groups=items.map(([k])=>[k,k+'Ef']);
   const checks=groups.map(keys=>'OR(NOT('+any(keys)+'),'+complete(keys)+')').join(',');
   const sum=groups.map(keys=>'IF('+any(keys)+','+keys.map(i).join('*')+',0)').join('+');
   return 'IF(AND('+valid('feedRate')+','+rate+'>0,'+any(groups.flat())+','+checks+(field?','+valid('cropYield')+','+yieldRef+'>0':'')+'),('+sum+')*'+rate+(field?'/'+yieldRef:'')+',"")';
  };
  return 'IF(OR(ISBLANK('+method+'),'+method+'=1),IF('+t('upstream')+','+i('upstream')+',""),IF('+method+'=2,'+calc(upstreamMaterials.slice(0,10),true)+',IF('+method+'=3,'+calc(upstreamMaterials.slice(10),false)+',"")))';
 };
 const multiTransport=()=>{
  const checks=upstreamLegs.map(keys=>'OR(NOT('+any(keys)+'),AND('+complete(keys)+','+i(keys[0])+'>=1,'+i(keys[0])+'<='+ (upstreamModes.length-1)+',INT('+i(keys[0])+')='+i(keys[0])+'))').join(',');
  const sum=upstreamLegs.map(keys=>'IF('+any(keys)+','+keys.slice(1).map(i).join('*')+'/1000,0)').join('+');
  return 'IF('+any(upstreamLegs.flat())+',IF(AND('+checks+'),'+sum+',""),'+transport+')';
 };
 const stageCells = farm ? dairyWorkbookStages() : [
  ['Upstream','Upstream supply',esaf?esafUpstreamExpr():legacy?'IF('+t('fixed')+','+i('fixed')+',"")':upstreamExpr(),'Scope not assigned'],
  ['Transport','Feedstock transport',multiTransport(),'Scope 3'],
  ['Process heat','Process energy',usedFactor('ng','gasfactor'),'Scope 1'],
  ['Electricity','Process energy',esaf?esafElectricityExpr():usedFactor('kwh','grid'),'Scope 2'],
  ['Chemicals and fugitives','Chemicals & fugitives',legacy?'""':downstreamExpr(0),'Scope not assigned'],
  ['Fuel distribution','Fuel distribution',legacy?'""':downstreamExpr(1),'Scope 3'],
  ['End use','Tailpipe & end use',esaf?esafEndExpr():legacy?'""':downstreamExpr(2),'Scope 3'],
  ...(esaf?[['Feedstock-derived process CO₂','Carbon balance',esafProcessExpr(),'Scope 1'],['Captured carbon uptake','Carbon balance',esafCreditExpr(),'Lifecycle adjustment']]:[])
 ];
 function dairyWorkbookStages() {
  const energy = '('+i('injected')+'*'+f('mmbtu')+'*'+f('delivered')+')';
  const methane = '('+i('methane')+'/100*'+f('ch4Scf')+'/1000)';
  const captured = '('+i('raw')+'*'+methane+')';
  const losses = '('+captured+'*'+i('leak')+'/100+('+i('biogasToUpgrading')+'*'+i('upgrading')+'/100+'+i('vent')+'+'+i('flare')+'*'+f('flareSlip')+')*'+methane+')';
  const counterfactual = ref(B,'eligible',7);
  return [
   ['Avoided baseline methane','Manure baseline','-MAX(0,MIN('+counterfactual+','+captured+'-'+losses+'))*1000000*'+f('ch4Gwp')+'/'+energy,'Lifecycle adjustment'],
   ['Methane leakage / slip','Digester and upgrading',losses+'*1000000*'+f('ch4Gwp')+'/'+energy,'Scope 1'],
   ['Grid electricity','Process energy',i('electricity')+'*'+f('grid')+'/'+energy,'Scope 2'],
   ['Process natural gas','Process energy',i('naturalGas')+'*'+f('mmbtu')+'*'+f('ngBasis')+'*'+f('gasfactor')+'/'+energy,'Scope 1'],
   ['Diesel use','Process energy',i('diesel')+'*'+f('dieselFactor')+'/'+energy,'Scope 1'],
   ['Pipeline delivery','Fuel distribution',i('pipe')+'*'+f('pipeFactor'),'Scope not assigned']
  ];
 }
 const ledgerHeaders = ['Emission source','Gross CI','Fuel share','Baseline CI','Scenario CI','Annual t CO₂e','Scope','Method / status'];
 function ledgerSection(heading) {
  section(C,heading);
  add(C,null,ledgerHeaders,Object.fromEntries(ledgerHeaders.map((_,i)=>[i,1])));
 }
 const isProp = !farm && !legacy && ['energy','mass','economic'].includes(mode);
 const baseScenario = run.evaluate(settings);
 const scenarioFactor = (key, pct) => ({
  Electricity:'(1-'+pct('power')+'/100)',Transport:'(1-'+pct('rail')+'/100*'+(farm?'0':f('railReduction'))+')',
  'Process heat':'(1-'+pct('heat')+'/100)*(1-'+pct('tuning')+'/100)',
  'Grid electricity':'(1-'+pct('power')+'/100)','Process natural gas':'(1-'+pct('gas')+'/100)',
  'Methane leakage / slip':'(1-'+pct('leak')+'/100)','Pipeline delivery':'(1-'+pct('demand')+'/100)'
 })[key] || '1';
 const scope = key => sharedKeys.includes(key) ? al(key,1)+'="Shared"' : 'FALSE';
 const validSettings = pct => controls.map(key=>'ISNUMBER('+pct(key)+'),'+pct(key)+'>=0,'+pct(key)+'<=100').join(',');
 const validFarmInput = farm ? 'AND(ISNUMBER('+c('energy')+'),'+run.dairySections.flatMap(([,keys])=>keys)
  .filter(key=>!['digester','temp'].includes(key)).map(key=>t(key)+','+i(key)+'>=0').join(',')+
  ',LEN(TRIM('+i('digester')+'))>0,'+['storage','methane','leak','upgrading'].map(key=>i(key)+'<=100').join(',')+
  ','+i('mcf')+'<=1,'+i('biogasToUpgrading')+'<='+i('raw')+','+i('vent')+'+'+i('flare')+'<='+i('raw')+')' : null;
 const stageFirst = sheets[C].rows.length + 1;
 const gross = b.gross || b.parts;
 let previousSection;
 for (const [key,heading,expr,scopeLabel] of stageCells) {
  if (heading !== previousSection) {
   ledgerSection(heading);
   previousSection = heading;
  }
  const n = sheets[C].rows.length+1;
  const value = gross[key];
  const share = isProp&&a.scope.includes(key)?b.allocation.factor:1;
  const net = value==null?'':value*share;
  const scenarioValue = value==null?'':baseScenario.parts[key]*share;
  add(C,key,[key,formula(farm?'IF('+validFarmInput+','+expr+',"")':expr,value??''),formula('IF('+scope(key)+','+al('factor')+',1)',share),
   formula('IF(AND(ISNUMBER(B'+n+'),ISNUMBER(C'+n+')),B'+n+'*C'+n+',"")',net),
   formula('IF(AND(ISNUMBER(D'+n+'),'+validSettings(setting)+'),D'+n+'*'+scenarioFactor(key,setting)+',"")',scenarioValue),
   formula('IF(AND(ISNUMBER(D'+n+'),ISNUMBER('+c('energy')+')),D'+n+'*'+c('energy')+'/1000000,"")',net===''?'':net*annual/1e6),
   scopeLabel,heading+' · '+status(value)],{1:4,2:69,3:4,4:4,5:4});
 }
 const disp = mode === 'displacement' ? b.allocation.adjustment : 0;
 const signedCredit = 'IF('+al('method')+'="'+allocationMethods.displacement+'",IF('+al('qa')+'="Ready",-'+al('avoided')+',"") ,0)';
 ledgerSection('Co-products and avoided emissions');
 const adj = add(C,'displacement',['Co-product displacement',null,null,formula(signedCredit,disp),formula(signedCredit,disp),
  formula('IF(AND(ISNUMBER(D'+(sheets[C].rows.length+1)+'),ISNUMBER('+c('energy')+')),D'+(sheets[C].rows.length+1)+'*'+c('energy')+'/1000000,"")',disp*annual/1e6),
  'Lifecycle adjustment','Applies only to documented displacement'],{3:4,4:4,5:4});
 const optionalChecks=legacy||farm?'':[0,1,2].map(index=>','+stageValid(index)).join('');
 const ready = 'AND(ISNUMBER('+c('energy')+'),'+al('qa')+'="Ready"'+
  (farm?','+validFarmInput:',COUNT('+stageCells.slice(0,4).map(([key])=>c(key,1)).join(',')+')=4'+optionalChecks)+')';
 const setValue = (sheet,key,expr,value,unit,note='') => {
  const row = sheets[sheet].rows[refs[sheet][key]-1];
  row.cells.splice(1,Infinity,formula(expr,value),unit,note);
  row.styles[1]=unit==='fraction'?69:
   sheet===C&&['baseline','scenario','reduction'].includes(key)?10:4;
 };
 const positives = stageCells.reduce((sum,[key])=>sum+Math.max(0,gross[key]*(isProp&&a.scope.includes(key)?b.allocation.factor:1)||0),0);
 setValue(C,'baseline','IF('+ready+',SUM(D'+stageFirst+':D'+adj+'),"")',b.ci,ciUnit,'Attributed emissions plus signed credit');
 setValue(C,'scenario','IF(AND('+ready+','+validSettings(setting)+'),SUM(E'+stageFirst+':E'+adj+'),"")',baseScenario.ci,ciUnit,'Uses the selected optimizer settings');
 setValue(C,'reduction','IF(AND(ISNUMBER('+c('baseline')+'),ISNUMBER('+c('scenario')+')),'+c('baseline')+'-'+c('scenario')+',"")',b.ci-baseScenario.ci,ciUnit);
 setValue(C,'gross','SUMIF(D'+stageFirst+':D'+adj+',">0")',positives,ciUnit);
 setValue(C,'credits','SUMIF(D'+stageFirst+':D'+adj+',"<0")',b.ci-positives,ciUnit);
 section(C,'Scope reconciliation');
 add(C,null,['Classification',null,null,'Baseline CI','Share of gross emissions','Annual t CO₂e'],{0:1,3:1,4:1,5:1});
 for (const label of ['Scope 1','Scope 2','Scope 3','Scope not assigned','Lifecycle adjustment']) {
  const total=stageCells.filter(([, , ,scopeLabel])=>scopeLabel===label).reduce((sum,[key])=>sum+(gross[key]||0)*(isProp&&a.scope.includes(key)?b.allocation.factor:1),label==='Lifecycle adjustment'?disp:0);
  const n = sheets[C].rows.length+1;
  const grossShare = label==='Lifecycle adjustment'?'""':
   'IF('+c('gross')+'>0,SUMIFS(D'+stageFirst+':D'+adj+',G'+stageFirst+':G'+adj+',"'+label+'",D'+stageFirst+':D'+adj+',">0")/'+c('gross')+',"" )';
  const positiveScope = stageCells.filter(([, , ,scopeLabel])=>scopeLabel===label)
   .reduce((sum,[key])=>sum+Math.max(0,gross[key]||0)*(isProp&&a.scope.includes(key)?b.allocation.factor:1),0);
  add(C,null,[label,null,null,formula('SUMIF(G'+stageFirst+':G'+adj+',"'+label+'",D'+stageFirst+':D'+adj+')',total),
   formula(grossShare,positives>0&&label!=='Lifecycle adjustment'?positiveScope/positives:''),
   formula('IF(ISNUMBER('+c('energy')+'),D'+n+'*'+c('energy')+'/1000000,"")',total*annual/1e6)],{4:69});
 }
 section(C,'Lifecycle contribution by emission source');
 add(C,null,['Stage','Baseline CI','Scenario CI','Reduction (g CO₂e/MJ)','Annual baseline t CO₂e','Annual scenario t CO₂e'],{0:1,1:1,2:1,3:1,4:1,5:1});
 const contributionFirst = sheets[C].rows.length+1;
 const stageLabels = [...stageCells.map(([key])=>key),'displacement'];
 const contributions = stageLabels.map(key=>{
  const title = key==='displacement'?'Co-product displacement':key;
  const share = isProp&&a.scope.includes(key)?b.allocation.factor:1;
  const before = key==='displacement'?disp:gross[key]==null?null:gross[key]*share;
  const after = key==='displacement'?disp:gross[key]==null?null:baseScenario.parts[key]*share;
  const n = sheets[C].rows.length+1;
  const guarded = (cell,expression) => 'IF(ISNUMBER('+cell+'),'+expression+',"")';
  add(C,null,[title,formula(guarded(c(key,3),c(key,3)),before??''),
   formula(guarded(c(key,4),c(key,4)),after??''),
   formula('IF(AND(ISNUMBER(B'+n+'),ISNUMBER(C'+n+')),B'+n+'-C'+n+',"")',before===null?'':before-after),
   formula('IF(AND(ISNUMBER(B'+n+'),ISNUMBER('+c('energy')+')),B'+n+'*'+c('energy')+'/1000000,"")',before===null?'':before*annual/1e6),
   formula('IF(AND(ISNUMBER(C'+n+'),ISNUMBER('+c('energy')+')),C'+n+'*'+c('energy')+'/1000000,"")',after===null?'':after*annual/1e6)]);
  return {title,before,after};
 });
 sheets[C].chart = {label:'Baseline and scenario by stage (g CO₂e/MJ)',first:contributionFirst,
  last:sheets[C].rows.length,category:'A',labels:contributions.map(row=>row.title),horizontal:true,
  series:[
   {name:'Baseline',value:'B',values:contributions.map(row=>row.before),color:'5F7D8C'},
   {name:'Scenario',value:'C',values:contributions.map(row=>row.after),color:'08765A'}
  ]};
 // Signed lifecycle magnitude shares use one absolute denominator per scenario.
 if(farm || contributions.some(row=>row.before<0||row.after<0)){
  section(C,'Lifecycle contribution magnitude shares');
  add(C,null,['Stage','Baseline magnitude share','Scenario magnitude share'],{0:1,1:1,2:1});
  const last=contributionFirst+contributions.length-1;
  const absTotal=column=>'SUMIF('+column+contributionFirst+':'+column+last+',">0")-SUMIF('+column+contributionFirst+':'+column+last+',"<0")';
  const baseMagnitude=contributions.reduce((sum,row)=>sum+Math.abs(row.before??0),0);
  const optMagnitude=contributions.reduce((sum,row)=>sum+Math.abs(row.after??0),0);
  contributions.forEach((row,j)=>{
   const n=contributionFirst+j;
   const shareFormula=column=>'IF(AND(ISNUMBER('+column+n+'),('+absTotal(column)+')>0),ABS('+column+n+')/('+absTotal(column)+'),"")';
   add(C,null,[row.title,formula(shareFormula('B'),row.before==null||!baseMagnitude?'':Math.abs(row.before)/baseMagnitude),formula(shareFormula('C'),row.after==null||!optMagnitude?'':Math.abs(row.after)/optMagnitude)],{1:69,2:69});
  });
  add(C,null,['Magnitude share = absolute stage CI / sum of absolute stage CI. Signs remain in the contribution table.']);
 }
 // Chart categories are scenarios, with lifecycle stages as stacked series.
 if(run.pro!==false){
  section(C,'Stacked lifecycle comparison · signed contributions');
  const letters=contributions.map((_,j)=>col(j+1));
  add(C,null,['Scenario',...contributions.map(row=>row.title)]);
  const start=sheets[C].rows.length+1;
  add(C,null,['Baseline',...contributions.map((row,j)=>formula('N(B'+(contributionFirst+j)+')',row.before??0))]);
  add(C,null,['Optimized',...contributions.map((row,j)=>formula('N(C'+(contributionFirst+j)+')',row.after??0))]);
  sheets[C].chart={label:'Lifecycle CI comparison (g CO₂e/MJ)',first:start,last:start+1,category:'A',labels:['Baseline','Optimized'],stacked:true,horizontal:false,series:contributions.map((row,j)=>({name:row.title,value:letters[j],values:[row.before??0,row.after??0],color:['176B4A','E5B34B','3678AB','8965AB','C97B38','5A9E9B','64748B','A84848'][j%8]}))};
 }
 writeAllocationAudit();

 function writeAllocationAudit() {
  const productRows = products.map((_,j)=>refs[A]['product'+j]);
  const included = col => productRows.map(n=>'B'+n+'=TRUE').map((enabled,j)=>'IF('+enabled+','+col(productRows[j])+',TRUE)');
  const count = 'COUNTIF(B'+productRows[0]+':B'+productRows.at(-1)+',TRUE)';
  const validProduct = 'AND('+count+'>0,'+included(n=>
   'AND(LEN(TRIM(A'+n+'))>0,ISNUMBER(C'+n+'),C'+n+'>0,'+
    'OR(D'+n+'="",AND(ISNUMBER(D'+n+'),D'+n+'>0)),OR(E'+n+'="",AND(ISNUMBER(E'+n+'),E'+n+'>=0)))'
  ).join(',')+')';
  const total = column => 'SUMIF(B'+productRows[0]+':B'+productRows.at(-1)+',TRUE,'+column+productRows[0]+':'+column+productRows.at(-1)+')';
  const withLhv = 'AND('+validProduct+','+included(n=>'ISNUMBER(F'+n+')').join(',')+')';
  const withPrice = 'AND('+validProduct+','+included(n=>'ISNUMBER(G'+n+')').join(',')+')';
  const validFuelMass = 'AND(ISNUMBER('+al('mass')+'),'+al('mass')+'>0)';
  const validFuelPrice = 'AND(ISNUMBER('+al('price')+'),'+al('price')+'>0)';
  const before = al('mass')+'*'+al('price');
  const shares = b.allocation?.shares || {};
  const proportional = 'OR('+['energy','mass','economic'].map(key=>al('method')+'="'+allocationMethods[key]+'"').join(',')+')';
  setValue(A,'energyShare','IF(AND('+proportional+','+withLhv+',ISNUMBER('+c('energy')+')),'+c('energy')+'/('+c('energy')+'+'+total('F')+'),"")',shares.energy??'','fraction');
  setValue(A,'massShare','IF(AND('+proportional+','+validProduct+','+validFuelMass+'),'+al('mass')+'/('+al('mass')+'+'+total('C')+'),"")',shares.mass??'','fraction');
  setValue(A,'economicShare','IF(AND('+proportional+','+withPrice+','+validFuelMass+','+validFuelPrice+'),'+before+'/('+before+'+'+total('G')+'),"")',shares.economic??'','fraction');
  const method = al('method');
  const eq = key => method+'="'+allocationMethods[key]+'"';
  const inactive = 'OR('+eq('none')+','+eq('displacement')+')';
  const selected = 'IF('+eq('energy')+','+al('energyShare')+',IF('+eq('mass')+','+al('massShare')+','+al('economicShare')+'))';
  const share = key => 'IF('+scope(key)+',N('+c(key,1)+'),0)';
  const sharedTotal = sharedKeys.map(share).join('+') || '0';
  const validShared = sharedKeys.map(key=>'IF('+scope(key)+',AND(ISNUMBER('+c(key,1)+'),'+c(key,1)+'>=0),TRUE)').join(',');
  const red = al('context')+'="'+allocationContexts.red+'"';
  const baseChecks = 'AND('+al('confirmed')+'=TRUE,'+al('class')+'="product",OR(NOT('+red+'),'+eq('energy')+'))';
  const propChecks = 'AND(OR('+['energy','mass','economic'].map(eq).join(',')+'),ISNUMBER('+selected+'),'+sharedTotal+'>0'+(validShared?','+validShared:'')+')';
  const dispChecks = 'AND(ISNUMBER('+al('avoided')+'),'+al('avoided')+'>0,LEN(TRIM('+al('evidence')+'))>0)';
  const qa = farm||legacy ? 'IF('+eq('none')+',"Ready","Use no allocation for this inventory")' :
   'IF('+eq('none')+',"Ready",IF(AND('+baseChecks+',IF('+eq('displacement')+','+dispChecks+','+propChecks+')),"Ready","Review allocation inputs"))';
  setValue(A,'qa',qa,'Ready','',farm?'Separate farm methane model':'Input readiness, not approval');
  setValue(A,'factor','IF('+al('qa')+'<>"Ready","",IF('+inactive+',1,'+selected+'))',b.allocation?.factor??1,'fraction');
  setValue(A,'shared','IF('+al('qa')+'<>"Ready","",IF('+inactive+',0,'+sharedTotal+'))',b.allocation?.shared??0,ciUnit);
  setValue(A,'adjustment','IF('+al('qa')+'<>"Ready","",IF('+eq('displacement')+',-'+al('avoided')+',-'+al('shared')+'*(1-'+al('factor')+')))',b.allocation?.adjustment??0,ciUnit);
  setValue(A,'reconcile','IF(ISNUMBER('+c('baseline')+'),IF(ABS(SUM(C'+refs[A][stageCells[0][0]]+':C'+refs[A][stageCells.at(-1)[0]]+')+'+al('adjustment')+'-'+c('baseline')+')<0.0000001,"PASS","REVIEW"),"Needs inputs")','PASS');
  for (const [key] of stageCells) {
   const row = sheets[A].rows[refs[A][key]-1];
   const value = gross[key];
   const shareValue = isProp&&a.scope.includes(key)?b.allocation.factor:1;
   row.cells[2] = formula('IF(ISNUMBER('+c(key,1)+'),'+c(key,1)+',"")',value??'');
   row.cells[3] = formula(c(key,2),shareValue);
   row.cells[4] = formula('IF(ISNUMBER('+c(key,3)+'),'+c(key,3)+',"")',value==null?'':value*shareValue);
   row.cells[5] = formula('IF(ISNUMBER('+al(key,4)+'),'+al(key,4)+'-'+al(key,2)+',"")',value==null?'':value*(shareValue-1));
  }
  sheets[A].validation = [
   [al('method').split('!').at(-1),farm||legacy?[allocationMethods.none]:Object.values(allocationMethods)],
   [al('context').split('!').at(-1),Object.values(allocationContexts)],
   [al('class').split('!').at(-1),['unreviewed','product','waste']],
   ...sharedKeys.map(key=>[al(key).split('!').at(-1),['Shared','Fuel-only']])
  ];
 }

 title(O,'Selected scenario and all sixteen combinations',simple);
 for (const key of controls) linked(O,null,labels[key],setting(key),settings[key],'%','Editable in Inputs');
 section(O,'Calculation settings and traceability');
 linked(O,null,'Baseline CI',c('baseline'),b.ci,ciUnit);
 linked(O,null,'Annual fuel energy',c('energy'),annual,'MJ/year');
 linked(O,null,'Planning CI target','IF(ISNUMBER('+i('target')+'),'+i('target')+',"")',target??'',ciUnit);
 if (!farm) {
  const grid = cache(inputs.grid);
  linked(O,null,'Applied baseline grid factor','IF(ISNUMBER('+f('grid')+'),'+f('grid')+',"")',grid,'g CO₂e/kWh');
  linked(O,null,'Rail / truck emissions ratio','1-'+f('railReduction'),1-.78,'ratio');
 }
 section(O,'Selected scenario and 16 combinations');
 const effectStages = farm
  ? [['Electricity reduction',['Grid electricity']],['Pipeline reduction',['Pipeline delivery']],
    ['Heat and methane reduction',['Process natural gas','Methane leakage / slip']]]
  : [['Electricity reduction',['Electricity']],['Transport reduction',['Transport']],
    ['Heat and tuning reduction',['Process heat']]];
 const headers = ['Scenario',...controls.map(key=>labels[key]+' (%)'),'Baseline CI','Scenario CI','CI reduction','Target','Annual costs','Net benefit',...effectStages.map(([label])=>label)];
 add(O,null,headers,Object.fromEntries(headers.map((_,index)=>[index,1])));
 const variants = [{key:'selected',title:'Selected scenario',levels:settings,inputs:true},
  ...Array.from({length:16},(_,mask) => {
   const levels = Object.fromEntries(controls.map((key,j)=>[key,mask&(1<<j)?100:0]));
   return {key:'case'+mask,title:controls.filter(key=>levels[key]).map(key=>labels[key]).join(' + ')||'Unchanged baseline',levels};
  })];
 function variantExpression(pct) {
  const parts = stageCells.map(([key])=>'N('+c(key,3)+')*'+scenarioFactor(key,pct));
  return 'IF(AND(ISNUMBER('+c('baseline')+'),'+validSettings(pct)+'),'+parts.join('+')+'+N('+c('displacement',3)+'),"")';
 }
 for (const variant of variants) {
  const {key,levels} = variant;
  const n = sheets[O].rows.length+1;
  const use = name => controls.includes(name) ? col(controls.indexOf(name)+1)+n : '0';
  const result = run.evaluate(levels);
  const scenario = result.ci;
  const effects = effectStages.map(([,stages])=>formula(
   'IF(ISNUMBER(G'+n+'),'+stages.map(stage=>'N('+c(stage,3)+')*(1-'+scenarioFactor(stage,use)+')').join('+')+',"")',
   stages.reduce((total,stage)=>total+((gross[stage]||0)-(result.parts[stage]||0))*(isProp&&a.scope.includes(stage)?b.allocation.factor:1),0)
  ));
  add(O,key,[variant.title,...controls.map(k=>variant.inputs?formula(setting(k),levels[k]):levels[k]),
   formula('IF(ISNUMBER('+c('baseline')+'),'+c('baseline')+',"")',b.ci),
   formula(variantExpression(use),scenario),
   formula('IF(ISNUMBER(G'+n+'),F'+n+'-G'+n+',"")',b.ci-scenario),
   formula('IF(AND(ISNUMBER(G'+n+'),ISNUMBER('+i('target')+')),IF(G'+n+'<='+i('target')+',"Meets","Above"),"No target")',
    target==null?'No target':scenario<=target?'Meets':'Above'),null,null,...effects]);
 }

 title(S,'Response, lever ranking and two-variable sensitivity',
  ['Measure / point','0%','25%','50%','75%','100%']);
 for (const key of controls) {
  const vals = [0,25,50,75,100].map(level=>formula(
   variantExpression(name=>name===key?String(level):'0'),
   run.evaluate(Object.fromEntries(controls.map(name=>[name,name===key?level:0]))).ci));
  add(S,key,[labels[key],...vals]);
 }
 section(S,'Tornado ranking · full setting reduction');
 add(S,null,['Measure','CI at 0%','CI at 100%','Current reduction','Remaining reduction','Full reduction'],
  {0:1,1:1,2:1,3:1,4:1,5:1});
 const ranked = controls.map(key=>({key,value:b.ci-run.evaluate(Object.fromEntries(controls.map(name=>[name,name===key?100:0]))).ci})).sort((x,y)=>y.value-x.value);
 const tornadoFirst = sheets[S].rows.length+1;
 const impact = ranked.map(({key,value})=>{
  const current = b.ci-run.evaluate(Object.fromEntries(controls.map(name=>[name,name===key?settings[key]:0]))).ci;
  const n = sheets[S].rows.length+1;
  const currentCI = variantExpression(name=>name===key?setting(key):'0');
  add(S,null,[labels[key],formula(ref(S,key,1),b.ci),formula(ref(S,key,5),b.ci-value),
   formula('IF(AND(ISNUMBER(B'+n+'),'+validSettings(setting)+'),B'+n+'-('+currentCI+'),"")',current),
   formula('IF(ISNUMBER(D'+n+'),F'+n+'-D'+n+',"")',value-current),
   formula('IF(ISNUMBER(B'+n+'),B'+n+'-C'+n+',"")',value)]);
  return {current,remaining:value-current};
 });
 sheets[S].chart = {label:'Lever reduction (g CO₂e/MJ)',first:tornadoFirst,last:tornadoFirst+ranked.length-1,
  category:'A',labels:ranked.map(item=>labels[item.key]),horizontal:true,stacked:true,
  series:[
   {name:'Current reduction',value:'D',values:impact.map(row=>row.current),color:'08765A'},
   {name:'Remaining reduction',value:'E',values:impact.map(row=>row.remaining),color:'B7D8CF'}
  ]};
 const x = controls.includes(run.heatX)?run.heatX:controls[0];
 const y = controls.includes(run.heatY)&&run.heatY!==x?run.heatY:controls.find(key=>key!==x);
 section(S,labels[x]+' × '+labels[y]+' · scenario CI');
 const levels = [0,25,50,75,100];
 const heatHeader = add(S,null,[labels[y]+' ↓ / '+labels[x]+' →',...levels],{0:1,1:1,2:1,3:1,4:1,5:1});
 for (const yLevel of levels) {
  const n = sheets[S].rows.length+1;
  add(S,null,[yLevel,...levels.map((xLevel,j)=>formula(
   variantExpression(key=>key===x?col(j+1)+'$'+heatHeader:key===y?'$A'+n:'0'),
   run.evaluate(Object.fromEntries(controls.map(key=>[key,key===x?xLevel:key===y?yLevel:0]))).ci))]);
 }
 sheets[S].heatmap = 'B'+(heatHeader+1)+':F'+(heatHeader+levels.length);

 title(E,'Documented CAPEX, cash flow, conditional credit value and abatement costs',
  ['Scenario / assumption','Scenario CI / value','Reduction','CAPEX','Fixed O&M','Power cost','Gas savings','Annualized capital','O&M change','Conditional LCFS','Net benefit','Cost per tonne','Target']);
 input(E,'used','Use displayed assumptions',finance.confirmed === true);
 const lcfsEconomics = [
  ['price','LCFS price','USD/t'],['share','LCFS eligible share','%'],['eer','Energy economy ratio','ratio']
 ];
 for (const [key,label,unit] of lcfsEconomics)
  input(E,key,label,screeningLcfs?cache(finance[key],null):null,unit,screeningLcfs?'User assumption':'Excluded for this pathway');
 for (const [key,label,unit] of [
  ['life','Project life','years'],['rate','Discount rate','%'],['ppa','Renewable electricity premium','USD/kWh'],
  ['gasPrice','Process natural gas price','USD/MJ'],['railCost','Rail transport cost change','USD/t-km'],
  ['pipeCost','Pipe delivery cost change','USD/MJ-mile']
 ]) input(E,key,label,cache(finance[key],null),unit,'User assumption');
 linked(E,null,'Annual fuel energy',c('energy'),annual,'MJ/year');
 linked(E,null,'Planning CI target','IF(ISNUMBER('+i('target')+'),'+i('target')+',"")',target??'',ciUnit);
 section(E,'Implementation costs by measure');
 add(E,null,['Measure','Capital cost (USD)','O&M change (USD/year)'],{0:1,1:1,2:1});
 for (const key of controls)
  add(E,key,[labels[key],cache(finance.cost[key]?.capex,null),cache(finance.cost[key]?.opex,null)],{1:2,2:2});
 const econChecks = [
  e('used')+'=TRUE','ISNUMBER('+c('baseline')+')',
  ...['life','rate','ppa','gasPrice',farm?'pipeCost':'railCost'].map(key=>'ISNUMBER('+e(key)+')'),
  ...(screeningLcfs?['price','share','eer'].map(key=>'ISNUMBER('+e(key)+')'):[]),
  ...['rate','ppa','gasPrice'].map(key=>e(key)+'>=0'),e('life')+'>0',
  ...(screeningLcfs?[e('price')+'>=0',e('share')+'>=0',e('share')+'<=100',e('eer')+'>0']:[]),
  ...controls.flatMap(key=>['ISNUMBER('+e(key)+')',e(key)+'>=0','ISNUMBER('+ref(E,key,2)+')'])
 ];
 const econOK = 'AND('+econChecks.join(',')+')';
 linked(E,'ready','Data readiness','IF('+econOK+',"Ready","Needs inputs")',finance.ready?'Ready':empty);
 const econStart = sheets[E].rows.length+2;
 section(E,'Annualized economics by scenario');
 const econValues=[];
 for (const {key,title:label,levels} of variants) {
  const allowed = expression => 'IF(AND('+e('ready')+'="Ready",ISNUMBER('+opt(key,6)+')),'+expression+',"")';
  const n=sheets[E].rows.length+1;
  const value=finance.ready?run.economics(levels):null;
  const pct=k=>controls.includes(k)?opt(key,controls.indexOf(k)+1)+'/100':'0';
  const capital=controls.map(k=>e(k)+'*'+pct(k)).join('+');
  const fixed=controls.map(k=>ref(E,k,2)+'*'+pct(k)).join('+');
  const power=(farm?i('electricity')+'*12/'+i('months'):(esaf?esafPowerExpr():i('kwh'))+'*'+c('energy'))+'*'+pct('power')+'*'+e('ppa');
  const gas=(farm?i('naturalGas')+'*'+f('mmbtu')+'*12/'+i('months')+'*'+pct('gas'):
   i('ng')+'*'+c('energy')+'*(1-(1-'+pct('heat')+')*(1-'+pct('tuning')+'))')+'*'+e('gasPrice');
  const transport=farm?i('pipe')+'*'+c('energy')+'*'+pct('demand')+'*'+e('pipeCost'):
   freightExpr()+'*'+c('energy')+'*'+pct('rail')+'*'+e('railCost');
  const capRecovery='IF('+e('rate')+'=0,1/'+e('life')+',('+e('rate')+'/100)/(1-(1+'+e('rate')+'/100)^(-'+e('life')+')))';
  const noCredit=e('share')+'=0';
  add(E,key,[label,
   formula('IF(ISNUMBER('+opt(key,6)+'),'+opt(key,6)+',"")',run.evaluate(levels).ci),
   formula('IF(ISNUMBER('+opt(key,7)+'),'+opt(key,7)+',"")',b.ci-run.evaluate(levels).ci),
   formula(allowed(capital),cache(value?.capex)),formula(allowed(fixed),cache(value?.fixed)),
   formula(allowed(power),cache(value?.electricityCost)),formula(allowed(gas),cache(value?.gasSavings)),
   formula(allowed('D'+n+'*'+capRecovery),cache(value?.annualCapex)),
   formula(allowed('E'+n+'+F'+n+'-G'+n+'+'+transport),cache(value?.opex)),
   formula(allowed(screeningLcfs?'IF('+noCredit+',0,C'+n+'*'+c('energy')+'*'+e('share')+'/100/1000000*'+e('price')+')':'0'),cache(value?.credit)),
   formula(allowed('J'+n+'-H'+n+'-I'+n),cache(value?.net)),
   formula(allowed('IF(C'+n+'>0,(H'+n+'+I'+n+')/(C'+n+'*'+c('energy')+'/1000000),"")'),cache(value?.mac)),
   formula(opt(key,8),target==null?'No target':run.evaluate(levels).ci<=target?'Meets':'Above')
  ]);
  econValues.push(cache(value?.net,null));
  sheets[O].rows[refs[O][key]-1].cells.splice(9,2,
   formula('IF(ISNUMBER('+ref(E,key,7)+'),'+ref(E,key,7)+'+'+ref(E,key,8)+',"")',value?value.annualCapex+value.opex:''),
   formula('IF(ISNUMBER('+ref(E,key,10)+'),'+ref(E,key,10)+',"")',cache(value?.net))
  );
 }
 sheets[E].chart={label:'Net annual benefit (USD/year)',first:econStart,last:econStart+variants.length-1,
  category:'A',value:'K',labels:variants.map(item=>item.title),values:econValues};
 writeCreditReport();

 function writeCreditReport() {
  title(R,'Program-separated screening estimates',simple);
  linked(R,'baseline','Baseline CI',c('baseline'),b.ci,ciUnit);
  linked(R,'scenario','Selected scenario CI',c('scenario'),baseScenario.ci,ciUnit);
  const band = (label,key,statusExpr,readyStatus) => {
   linked(R,key,label,statusExpr,readyStatus,'','Conditional planning only');
  };
  const screenSupported = ['rd','bd','ethanol','rng'].includes(b.path.fuel);
  const rng = b.path.fuel === 'rng';
  const lcfs = credit.lcfs;
  const rin = credit.rin;
  const z45 = credit.z45;
  const present = (...keys) => keys.map(key=>'ISNUMBER('+r(key)+')').join(',');
  const only = (flag, expr) => 'IF(OR('+r(flag)+'="Ready",'+r(flag)+'="Conditional"),'+expr+',"")';
  section(R,'California LCFS');
  const lcfsConfig = documentedLcfs[b.path.fuel];
  let lcReady = false, baseLc = null, optLc = null;
  if (lcfsConfig) {
   const use = lcfsConfig.uses[lcfs.use];
   const validInputs = use &&
    [lcfs.approvedCi,lcfs.quantity,lcfs.price].every(Number.isFinite) && lcfs.quantity>=0 && lcfs.price>=0;
   input(R,'lcUse','2026 fuel use',use?.[0]);
   input(R,'lcCode','CARB fuel pathway code',lcfs.pathCode);
   input(R,'lcConfirm','Reporting conditions reviewed',lcfs.confirmed);
   input(R,'lcApprovedCi','Approved pathway CI before EER adjustment',lcfs.approvedCi,ciUnit);
   input(R,'lcQuantity','Qualifying 2026 fuel quantity',lcfs.quantity,lcfsConfig.unit);
   input(R,'lcPrice','Credit price',lcfs.price,'USD/t');
   const useFactor = index => lcfsConfig.uses.reduceRight((otherwise, item) =>
    'IF('+r('lcUse')+'="'+item[0]+'",'+item[index]+','+otherwise+')','""');
   linked(R,'lcBenchmark','2026 benchmark CI',useFactor(1),use?.[1]??'',ciUnit,'17 CCR §95484');
   linked(R,'lcEer','Energy economy ratio',useFactor(2),use?.[2]??'','ratio','17 CCR §95486.1, Table 5');
   input(R,'lcEnergy','CARB fuel energy density',lcfsConfig.energy,'MJ/'+lcfsConfig.unit,'17 CCR §95486, Table 4');
   band('LCFS status','lcReady','IF(AND('+present('lcBenchmark','lcEer','lcApprovedCi','lcQuantity','lcPrice')+','+r('lcQuantity')+'>=0,'+r('lcPrice')+'>=0),IF(AND(LEN(TRIM('+r('lcCode')+'))>0,'+r('lcConfirm')+'=TRUE),"Ready","Conditional"),"Needs inputs")',
    validInputs?(lcfs.confirmed&&lcfs.pathCode?'Ready':'Conditional'):empty);
   const raw = '('+r('lcBenchmark')+'*'+r('lcEer')+'-'+r('lcApprovedCi')+')*'+r('lcQuantity')+'*'+r('lcEnergy')+'/1000000';
   const balance = validInputs ? documentedLcfsBalance(b.path.fuel,use,lcfs.approvedCi,lcfs.quantity) : null;
   linked(R,'lcBalance','Estimated LCFS balance',only('lcReady',b.path.fuel==='saf'?'MAX(0,'+raw+')':raw),cache(balance),'t CO₂e','Positive = credits. Negative = deficits.');
   linked(R,'lcValue','Estimated LCFS value',only('lcReady',r('lcBalance')+'*'+r('lcPrice')),
    cache(balance===null?null:balance*lcfs.price),'USD','Negative value represents estimated deficit cost.');
  } else {
   for (const [key,label,value,unit] of [
    ['lcConfirm','Eligibility reviewed by user',lcfs.confirmed],['lcBenchmark','Benchmark CI',lcfs.benchmark,ciUnit],
    ['lcShare','Eligible production share',lcfs.share,'%'],['lcPrice','Credit price',lcfs.price,'USD/t'],['lcEer','Energy economy ratio',lcfs.eer,'ratio']
   ]) input(R,key,label,value,unit);
   lcReady = screenSupported && [lcfs.benchmark,lcfs.share,lcfs.price,lcfs.eer].every(Number.isFinite) &&
    lcfs.benchmark>=0 && lcfs.share>=0 && lcfs.share<=100 && lcfs.price>=0 && lcfs.eer>0;
   const lcState = !screenSupported?'Not modeled':lcReady?(lcfs.confirmed?'Ready':'Conditional'):empty;
   band('LCFS status','lcReady',screenSupported?'IF(AND(ISNUMBER('+c('baseline')+'),'+
    present('lcBenchmark','lcShare','lcPrice','lcEer')+','+r('lcShare')+'>=0,'+r('lcShare')+'<=100,'+
    r('lcBenchmark')+'>=0,'+r('lcPrice')+'>=0,'+r('lcEer')+'>0),IF('+r('lcConfirm')+'=TRUE,"Ready","Conditional"),"Needs inputs")':'"Not modeled"',lcState);
   baseLc = lcReady?(lcfs.benchmark*lcfs.eer-b.ci)*annual*lcfs.share/100/1e6:null;
   optLc = lcReady?(lcfs.benchmark*lcfs.eer-baseScenario.ci)*annual*lcfs.share/100/1e6:null;
   for (const [key,label,ci,result] of [['lcBase','Baseline volume','baseline',baseLc],['lcOpt','Scenario volume','scenario',optLc]])
    linked(R,key,label,only('lcReady','IF(ISNUMBER('+c(ci)+'),('+r('lcBenchmark')+'*'+r('lcEer')+'-'+c(ci)+')*'+c('energy')+'*'+r('lcShare')+'/100000000,"")'),cache(result),'t CO₂e/year');
   linked(R,'lcEligible','Eligible annual energy',only('lcReady',c('energy')+'*'+r('lcShare')+'/100'),
    lcReady?annual*lcfs.share/100:'','MJ/year');
   linked(R,'lcBaseValue','Baseline conditional gross value',only('lcReady',r('lcBase')+'*'+r('lcPrice')),
    lcReady?baseLc*lcfs.price:'','USD/year');
   linked(R,'lcOptValue','Scenario conditional gross value',only('lcReady','IF(ISNUMBER('+r('lcOpt')+'),'+r('lcOpt')+'*'+r('lcPrice')+',"")'),
    lcReady?optLc*lcfs.price:'','USD/year');
   linked(R,'lcDelta','Incremental conditional value',only('lcReady','IF(ISNUMBER('+r('lcOpt')+'),('+r('lcOpt')+'-'+r('lcBase')+')*'+r('lcPrice')+',"")'),
    lcReady?(optLc-baseLc)*lcfs.price:'','USD/year');
  }

  if (!lcfsConfig && screenSupported) {
   section(R,'California LCFS · comparison');
   add(R,null,['Metric','Baseline','Scenario','Unit'],{0:1,1:1,2:1,3:1});
   for (const [label,before,after,unit,valueBefore,valueAfter,linkedToCi] of [
    ['Carbon intensity','baseline','scenario',ciUnit,b.ci,baseScenario.ci,true],
    ['Credit volume','lcBase','lcOpt','t CO₂e/year',baseLc??'',optLc??'',false],
    ['Conditional gross value','lcBaseValue','lcOptValue','USD/year',lcReady?baseLc*lcfs.price:'',lcReady?optLc*lcfs.price:'',false]
   ]) {
    const source = linkedToCi?c:r;
    const link = key=>linkedToCi?source(key):only('lcReady',source(key));
    add(R,null,[label,formula(link(before),valueBefore),formula(link(after),valueAfter),unit],{1:4,2:4});
   }
  }

  section(R,'Renewable Fuel Standard · RINs');
  for (const [key,label,value,unit] of [
   ['rinConfirm','Eligibility reviewed by user',rin.confirmed],['rinCode','Approved D-code',rin.code],['rinYear','Compliance year',rin.year,'year'],
   ['rinShare','Eligible production share',rin.share,'%'],['rinPrice','RIN price',rin.price,'USD/RIN'],['rinEv','Equivalence value',rng?null:rin.ev,'RIN/gal']
  ]) input(R,key,label,value,unit);
  const rinEnergyUnit = 77000*.00105505585262;
  const rinCodes = ['D3','D4','D5','D6','D7'];
  const rinLhv = b.path.fuel==='rd' ? ',OR('+r('rinYear')+'<>2026,ABS('+r('rinEv')+'-1.7)>=0.001,'+f('energy')+'/0.00105505585262>=123500)' : '';
  const rinCheck = screenSupported && [2026,2027].includes(rin.year) && [rin.year,rin.share,rin.price].every(Number.isFinite) && rin.share>=0 && rin.share<=100 &&
   rin.price>=0 && (rng || (Number.isFinite(rin.ev)&&rin.ev>0&&rin.ev<=5)) &&
   (b.path.fuel!=='rd'||rin.year!==2026||Math.abs(rin.ev-1.7)>=.001||b.path.energy/.00105505585262>=123500);
  band('RIN status','rinReady',screenSupported?'IF(AND(ISNUMBER('+c('baseline')+'),OR('+r('rinYear')+'=2026,'+r('rinYear')+'=2027),'+
   present('rinShare','rinPrice','rinYear')+','+r('rinShare')+'>=0,'+r('rinShare')+'<=100,'+r('rinPrice')+'>=0'+
   (rng?'':','+present('rinEv')+','+r('rinEv')+'>0,'+r('rinEv')+'<=5')+rinLhv+'),IF(AND('+r('rinConfirm')+'=TRUE,OR('+rinCodes.map(code=>r('rinCode')+'="'+code+'"').join(',')+')),"Ready","Conditional"),"Needs inputs")':'"Not modeled"',
   !screenSupported?'Not modeled':rinCheck?(rin.confirmed&&rinCodes.includes(rin.code)?'Ready':'Conditional'):empty);
  const modeledRins=rinCheck?(rng?annual/rinEnergyUnit:b.volume*rin.ev)*rin.share/100:null;
  linked(R,'rinCount','Annual RINs · baseline and scenario',only('rinReady',(rng?c('energy')+'/'+rinEnergyUnit:i('volume')+'*'+r('rinEv'))+'*'+r('rinShare')+'/100'),cache(modeledRins),'RIN/year');
  linked(R,'rinValue','Conditional gross value',only('rinReady',r('rinCount')+'*'+r('rinPrice')),rinCheck?modeledRins*rin.price:'','USD/year');
  linked(R,'rinDelta','Incremental RIN value from CI only',only('rinReady','0'),rinCheck?0:'','USD/year');

  section(R,'45Z · separately documented rates');
  for (const [key,label,value,unit] of [
   ['zQty','Qualifying volume sold',z45.qty,'qualifying gal / GGE'],['zBase','Baseline 45Z emissions rate',z45.base,'kg CO₂e/MMBtu'],
   ['zOpt','Scenario 45Z emissions rate',z45.opt,'kg CO₂e/MMBtu'],['zPwa','PWA applies',z45.pwa],
   ['zDomestic','Qualified U.S. facility and producer',z45.domestic],['zOrigin','Qualifying feedstock origin reviewed',z45.origin],
   ['zReg','IRS registration reviewed',z45.registered],['zSale','Qualifying sale and double counting reviewed',z45.sale]
  ]) input(R,key,label,value,unit);
  const confirmations = ['zDomestic','zOrigin','zReg','zSale'];
  const eligibilityReviewed = z45.domestic&&z45.origin&&z45.registered&&z45.sale;
  const zSupported = ['bd','rd','ethanol','saf','rng','h2'].includes(b.path.fuel);
  const animal = ['Dairy manure','Swine manure','Beef cattle manure'].includes(b.path.feedstock);
  const zReady = zSupported && ['yes','no'].includes(z45.pwa)&&[z45.qty,z45.base,z45.opt].every(Number.isFinite)&&
   z45.qty>0&&z45.base<=50&&z45.opt<=50&&(animal||z45.base>=0&&z45.opt>=0);
  band('45Z status','zReady',zSupported?'IF(AND('+present('zQty','zBase','zOpt')+
   ','+r('zQty')+'>0,'+r('zBase')+'<=50,'+r('zOpt')+'<=50,OR('+r('zPwa')+'="yes",'+r('zPwa')+'="no")'+
   (animal?'':','+r('zBase')+'>=0,'+r('zOpt')+'>=0')+'),IF(AND('+confirmations.map(key=>r(key)+'=TRUE').join(',')+'),"Ready","Conditional"),"Needs inputs")':'"Not modeled"',!zSupported?'Not modeled':zReady?(eligibilityReviewed?'Ready':'Conditional'):empty);
  input(R,'zBaseAmount','Base screening amount',.22,'USD/gal or GGE','2026 workspace reference');
  input(R,'zPwaAmount','PWA screening amount',1.09,'USD/gal or GGE','2026 workspace reference');
  const amount=z45.pwa==='yes'?1.09:.22;
  const estimate=rate=>Math.round((z45.qty*amount*Math.round((50-rate)/5)/10+Number.EPSILON)*100)/100;
  for (const [key,label,rate,value] of [['zBaseValue','Baseline tax credit','zBase',z45.base],['zOptValue','Scenario tax credit','zOpt',z45.opt]])
   linked(R,key,label,only('zReady','ROUND('+r('zQty')+'*IF('+r('zPwa')+'="yes",'+r('zPwaAmount')+','+r('zBaseAmount')+')*ROUND((50-'+r(rate)+')/50,1),2)'),zReady?estimate(value):'','USD/year');
  linked(R,'zDelta','Incremental tax credit',only('zReady',r('zOptValue')+'-'+r('zBaseValue')),zReady?estimate(z45.opt)-estimate(z45.base):'','USD/year');
  section(R,'Other programmes in the client review workbook');
  for (const label of ['Oregon CFP','Washington CFS','Canada CFR','EU RED III','ICAO CORSIA','FuelEU Maritime','Brazil RenovaBio'])
   add(R,null,[label,'Not modelled here','','No eligible activity or programme-specific result in this CIVanta New run.']);
  section(R,'Credit stacking and integrity');
  add(R,null,['Report each programme separately','','','Confirm eligibility and any double-counting restrictions before combining estimates.']);

 }

 title(G,'Reference catalog · separate from facility factors',[...simple,'Basis / detail']);
 for (const [heading,entries] of run.referenceGroups) {
  section(G,heading);
  for (const row of entries) add(G,null,row);
 }
 if (farm) {
  for (const key of Object.keys(refs[F]).filter(key=>key!=='grid')) {
   const row = sheets[F].rows[refs[F][key]-1].cells;
   linked(G,key,row[0],f(key),row[1],row[2],'Dairy screening model constant');
  }
 }
 add(G,null,['Model scope','Facility factors applied to this run are on Emission factors.']);

 title(K,'How to read and edit this workbook',['Key','Meaning']);
 for (const row of [
  ['Amber cells','Editable source inputs. Enter values in the displayed units.'],
  ['Green cells','Linked calculations. Excel recalculates on open or edit.'],
  ['Blank / Not provided','No documented value was entered. Optional gaps are excluded from the total.'],
  ['Zero','Explicit zero or a calculation with zero activity.'],
  ['Conditional','Numeric inputs support a planning estimate; programme eligibility remains unconfirmed.'],
  ['Needs inputs','The defined prerequisites have not been met for this output.'],
  ['No allocation','Each stage remains fully attributed to the fuel.'],
  ['Screening output','Results are model estimates and do not establish program approval.']
 ]) add(K,null,row);

 title(M,'Applied emission-factor register',['Factor','Value used','Units','Source / basis']);
 for (const [key,index] of Object.entries(refs[F])) {
  const [label,value,unit,source] = sheets[F].rows[index-1].cells;
  const current = value?.f ? value.v : value;
  add(M,null,[label,formula('IF(ISNUMBER('+f(key)+'),'+f(key)+',"")',current??''),unit,source],{1:4});
 }
 section(M,'Calculation methods, factor provenance and reference links');
 add(M,null,['Topic','Method or source','Application'],{0:1,1:1,2:1});
 for (const row of [
  ['CIVanta workflow','https://www.globalbioenergywatch.org/civanta','Active plant snapshot and scenario settings'],
  ['Fuel energy basis',run.energySource,'Applied value and units are on Emission factors'],
  ['Lifecycle emissions','Activity × applicable factor, normalized to MJ of fuel','Direct entries are normalized in the form'],
  ['Allocation','Allocate only selected shared gross stages; fuel-specific emissions stay with fuel','Displacement is a separate documented signed credit'],
  ['Optimizer','Apply the selected measures to the relevant gross activities before reallocation','Heat and tuning apply sequentially to the same process heat'],
  ['Conditional LCFS','https://ww2.arb.ca.gov/our-work/programs/low-carbon-fuel-standard','Separate program inputs'],
  ['Conditional RINs','https://www.epa.gov/renewable-fuel-standard-program','Eligible quantity and approved equivalence value'],
  ['Conditional 45Z','https://www.irs.gov/pub/irs-drop/n-26-53.pdf','Requires independently supplied emissions rates; annual credit rounded to cents'],
  ['Reference factors','See Global factor library and Emission factors','Facility overrides are recorded on the applied sheet'],
  ['Chemicals & fugitives','kg input/MJ × documented g CO₂e/kg; fossil CO₂ kg/MJ × 1000','Exclude overlap with upstream and utilities'],
  ['Fuel distribution','Sum km × kg finished fuel/MJ × g CO₂e/tonne-km / 1000','Use mode-specific factors and actual transported mass per leg'],
  ...(esaf?[
   ['e-SAF upstream','H₂ and captured CO₂ mass × supplier factors + other upstream CI','Exclude separately modeled site electricity, heat, freight, and carbon credit'],
   ['e-SAF power','H₂ mass × electrolysis kWh/kg + CO₂ mass × capture kWh/kg + synthesis kWh/MJ','Total kWh/MJ × consumption-weighted electricity factor'],
   ['e-SAF carbon balance','Net captured CO₂ input × 1000 = gross fuel combustion CO₂ + feedstock-derived process CO₂ released + carbon exported in other outputs (g CO₂ mass-equivalent/MJ)','Reconciles within 0.01 g/MJ; do not count the same process carbon in fugitives.'],
   ['e-SAF carbon accounting','Gross combustion and process CO₂ shown separately; documented DAC adjustment offsets returned atmospheric carbon up to supplied carbon net of exports. Other methods permit only documented retained carbon; no adjustment for unverified sources.','Physical screening balance, not a regulatory certification. No permanent sequestration claim.'],
   ['PEM reference','https://www.energy.gov/cmei/fuels/technical-targets-proton-exchange-membrane-electrolysis','55 kWh/kg H₂ example; not a facility default'],
   ['RFNBO methodology reference','https://eur-lex.europa.eu/eli/reg_del/2023/1185/oj','Separate eligibility verification required; this is not an RFNBO compliance tool']
  ]:[]),
  ['End use','(fossil CO₂ + CH₄ × GWP + N₂O × GWP) per activity unit / MJ per same unit','User-supplied vehicle-specific factors; biogenic CO₂ excluded, subject to program boundary']
 ]) add(M,null,row);
 title(P,'Copyright, permitted use and data protection',['Topic','Guidelines']);
 sheets[P].rows[1].cells[0] = 'Global Bioenergy Watch (GBW)';
 for (const row of [
  ['Copyright','© '+new Date().getFullYear()+' Global Bioenergy Watch. All rights reserved in original GBW content.'],
  ['Intellectual property','CIvanta’s original software, workbook design, proprietary calculation logic, models and analytical methods remain the intellectual property of GBW. Third-party data, factors and methodologies remain subject to their respective ownership and terms.'],
  ['Permitted use','Pilot participants may use this workbook for internal technical evaluation, scenario testing and feedback under the applicable pilot terms. Input editing and recalculation are permitted.'],
  ['Redistribution and reuse','Do not distribute, publish, resell, sublicense or incorporate GBW’s proprietary workbook materials into another product without prior written permission, except as permitted by applicable law or written agreement.'],
  ['Confidentiality','Treat non-public facility data, commercial information, model details and identifiable results as confidential. Observe any signed mutual NDA and applicable confidentiality obligations.'],
  ['Participant data ownership','Participants retain their rights in data and materials they supply. This notice does not transfer ownership of participant data to GBW.'],
  ['Secure storage and sharing','Store downloaded files in an approved, access-controlled location. Share only with authorized colleagues who need the information. Use secure transfer methods and avoid public links or personal cloud storage for confidential files.'],
  ['External AI and third parties','Do not upload confidential participant data or proprietary GBW content to unapproved AI tools, external services or third parties. Obtain the necessary authorization before external processing or disclosure.'],
  ['Data minimization','Use sample, synthetic or appropriately anonymized data where practical. Avoid including unnecessary personal information or sensitive identifiers.'],
  ['Retention and deletion','Follow the applicable pilot agreement, NDA, organizational retention requirements and law when retaining, returning or securely deleting data. Report suspected unauthorized disclosure promptly to the relevant information owner.'],
  ['Workbook security','This pilot workbook is editable and is not password-protected. The copyright notice and guidelines do not technically restrict copying, editing or redistribution.'],
  ['Results and limitations','CIvanta outputs are indicative screening estimates, not certified carbon intensity scores or regulatory approvals. Independently verify results before relying on them for regulatory, financial or commercial decisions.'],
  ['Questions and permissions','Contact info@globalbioenergywatch.org for permissions, pilot feedback or data protection questions.'],
  ['Website','https://www.globalbioenergywatch.org/civanta'],
  ['Applicable agreements','These guidelines are informational and do not amend or replace a signed NDA, pilot agreement, applicable license or legal obligation.']
 ]) add(P,null,row);
 if (run.pro === false) {
  for (const key of ['scenario','reduction']) sheets[C].rows[refs[C][key]-1].cells = [];
  for (const key of [...stageCells.map(([key])=>key),'displacement'])
   sheets[C].rows[refs[C][key]-1].cells[4] = null;
  for (const row of sheets[C].rows) {
   if (row.cells[0] === 'Emission source') row.cells[4] = null;
   if (row.cells[0] === 'Stage') for (const index of [2,3,5]) row.cells[index] = null;
  }
  for (let index=contributionFirst-1;index<contributionFirst-1+stageLabels.length;index++)
   for (const column of [2,3,5]) sheets[C].rows[index].cells[column] = null;
  sheets[C].chart.label = 'Baseline by stage (g CO₂e/MJ)';
  sheets[C].chart.series = [sheets[C].chart.series[0]];
  sheets[I].rows.splice(refs[I]['setting:'+controls[0]]-2);
  sheets[M].rows = sheets[M].rows.filter(row=>!['Optimizer','Conditional LCFS','Conditional RINs','Conditional 45Z'].includes(row.cells[0]));
  return [P,C,...(farm?[B]:[]),I,F,G,K,M,A].map(name=>sheets[name]);
 }
 return [P,C,...(farm?[B]:[]),I,F,G,K,O,S,E,R,M,A].map(name=>sheets[name]);
}

let getSavedCreditInputs = () => ({});

function fullCivantaSnapshot(b) {
 const saved = getSavedCreditInputs();
 const value = id => saved[id] === '' ? null : saved[id] ?? null;
 const number = id => value(id) === null || !Number.isFinite(Number(value(id))) ? null : Number(value(id));
 const checked = id => saved[id] === true;
 const confirmed = $('confirmEconomics').checked;
 const settings = {...optim};
 const finance = structuredClone(econ);
 return {
  plant:$('activePlantName').textContent, baseline:b,
  inputs:{...(b.kind==='dairy'?b.inputs:generic)}, allocation:structuredClone(allocation),
  settings, heatX, heatY, labels:OPT_LABELS, controls:optControls(), target:Number.isFinite(optimizationTarget)?optimizationTarget:null,
  measuredLhv:b.kind==='generic' && usesMeasuredLhv(b.path),
  energySource:b.kind==='dairy'?'CIVanta dairy screening model':productionBasis(CATALOG.find(path=>path.id===b.path.id)).source,
  fieldLabels:Object.fromEntries([...gfields,...gadvance,...inventoryDetails,energyField,...DSEC.flatMap(group=>group.fields)]
   .map(([key,label,unit])=>[key,[label,key==='digester'?'':unit]])),
  dairySections:DSEC.filter(group=>group.fields.length).map(group=>[group.title,group.fields.map(([key])=>key)]),
  finance:{...finance,confirmed,ready:confirmed&&!economicInputError()},
  credit:{
   lcfs:{confirmed:checked('lconfirm'),benchmark:number('bench'),share:number('share'),price:number('lcfsprice'),eer:number('eer'),
    use:number('lcfsUse'),pathCode:value('lcfsPathCode')?.trim(),approvedCi:number('lcfsApprovedCi'),quantity:number('lcfsQuantity')},
   rin:{confirmed:checked('rinConfirmed'),code:value('rinDcode'),year:number('rinYear'),share:number('rinShare'),
    price:number('rinPrice'),ev:number('rinEv')},
   z45:{domestic:checked('z45Domestic'),origin:checked('z45Origin'),registered:checked('z45Reg'),sale:checked('z45Sale'),
    qty:number('z45Qty'),base:number('z45BaseRate'),
    opt:number('z45OptRate'),pwa:value('z45Pwa')}
  },
  referenceGroups:[['CIVanta coefficients and pathway energy references',[
   ['Truck-to-rail screening reduction',.78,'fraction','CIVanta optimizer coefficient'],
   ['Energy conversion',.00105505585262,'MJ/Btu','CIVanta unit conversion'],
   ['Renewable gas RIN energy basis',77000,'Btu LHV/RIN','CIVanta RIN screening method'],
   ...CATALOG.filter(path=>path.energy>0).map(path=>[path.name,path.energy,'MJ/'+(path.fuel==='rng'?'MMBtu':path.fuel==='h2'?'kg':'US gal'),'Catalog energy reference'])
  ]]],
  evaluate:levels=>scenarioFor(b,levels),
  economics:levels=>economicScenarioFor(b,levels,finance)
 };
}

async function downloadCivantaExcel(options = {}) {
 if (!baseline || excelDownloadPending) return false;
 excelDownloadPending = true;
 syncExcelDownloadActions();
 setExcelDownloadStatus('Preparing workbook…');
 try {
  const pro = await civantaPro.refresh();
  if (!pro) {
   if (!options.silent) void civantaPro.enter('download', () => downloadCivantaExcel());
   return false;
  }
  if (options.silent) {
   if (options.termsAccepted !== true) return false;
  } else {
   setExcelDownloadStatus('');
   const {requestExcelConsent} = await import('./excel-consent.mjs?v=1');
   if (!(await requestExcelConsent(openWorkspaceDialog))) return false;
   civantaTrack('civanta_excel_terms_accepted', {terms_version:'2026-09',privacy_version:'2026-11'});
   if (!(await civantaPro.refresh())) return false;
  }
  if (!baseline) return;
  setExcelDownloadStatus('Preparing workbook…');
  const run = fullCivantaSnapshot(baseline);
  run.pro = pro;
  const asset = async name => {
   const response = await fetch(new URL(name, location.href));
   if (!response.ok) throw new Error('The workbook formatting assets could not be loaded.');
   return response;
  };
  const [{__modules, DAIRY},styles,logo] = await Promise.all([
   import('/tools/workspace-engine.mjs'),
   asset('assets/client-workbook-styles.xml').then(response=>response.text()),
   asset('assets/client-workbook-logo.png').then(async response=>new Uint8Array(await response.arrayBuffer()))
  ]);
  const referenceGroups = new Map();
  for (const row of __modules['gbw-workspace/engine/source/ci-model.mjs'].backgroundFactors()) {
   if (!referenceGroups.has(row.group)) referenceGroups.set(row.group,[]);
   referenceGroups.get(row.group).push([row.item,row.value,row.unit,row.source,row.detail]);
  }
  run.referenceGroups.push(
   ...referenceGroups,
   ['Dairy model grid references', Object.entries(DAIRY.LCFS_EF.grid).map(([region,value])=>[region,value,'g CO₂e/kWh','GBW dairy model reference'])]
  );
  const url = URL.createObjectURL(cvWorkbookZip(buildFullCivantaReport(run),styles,logo));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'CIVanta-'+run.baseline.path.id+'.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  setExcelDownloadStatus('');
  civantaTrack('civanta_excel_downloaded', {pathway_id: run.baseline.path.id, stage_name: civantaStageNames[stage], ci: civantaRound(baseline.ci), ...civantaScenario()});
  return true;
 } catch (error) {
  setExcelDownloadStatus('Excel download could not start. ' + error.message);
  civantaTrack('civanta_excel_download_failed', {pathway_id: sel.id || null, error: String(error.message).slice(0, 200)});
  return false;
 } finally {
  excelDownloadPending = false;
  syncExcelDownloadActions();
 }
}
for (const button of excelDownloadButtons) button.addEventListener('click',downloadCivantaExcel);

function civantaChartAnchor(sheet) {
 const height = sheet.chart.horizontal ? 3100000 : 4350000;
 return '<xdr:oneCellAnchor><xdr:from><xdr:col>'+sheet.widths.length+'</xdr:col><xdr:colOff>140000</xdr:colOff><xdr:row>10</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'+
  '<xdr:ext cx="6900000" cy="'+height+'"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="CIVanta analysis chart"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>'+
  '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId2"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>';
}

function civantaChartXml(sheet) {
 const chart = sheet.chart;
 const direction = chart.horizontal ? 'bar' : 'col';
 const axisPositions = chart.horizontal ? ['l','b'] : ['b','l'];
 const range = col => encXml("'"+sheet.name+"'!$"+col+"$"+chart.first+":$"+col+"$"+chart.last);
 const points = (values,numeric) => values.map((value,i)=>value==null?'':'<c:pt idx="'+i+'"><c:v>'+encXml(numeric?Number(value):value)+'</c:v></c:pt>').join('');
 const series = chart.series || [{value:chart.value,values:chart.values,color:'08765A'}];
 const seriesXml = series.map(({name,value,values,color},index)=>
  '<c:ser><c:idx val="'+index+'"/><c:order val="'+index+'"/>'+
  (name?'<c:tx><c:v>'+encXml(name)+'</c:v></c:tx>':'')+
  '<c:spPr><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill></c:spPr>'+
  '<c:cat><c:strRef><c:f>'+range(chart.category)+'</c:f><c:strCache><c:ptCount val="'+chart.labels.length+'"/>'+points(chart.labels,false)+'</c:strCache></c:strRef></c:cat>'+
  '<c:val><c:numRef><c:f>'+range(value)+'</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="'+values.length+'"/>'+points(values,true)+'</c:numCache></c:numRef></c:val></c:ser>'
 ).join('');
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'+
  '<c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>'+encXml(chart.label)+'</a:t></a:r></a:p></c:rich></c:tx></c:title>'+
  '<c:plotArea><c:layout/><c:barChart><c:barDir val="'+direction+'"/><c:grouping val="'+(chart.stacked?'stacked':'clustered')+'"/>'+
  seriesXml+'<c:gapWidth val="65"/>'+(chart.stacked?'<c:overlap val="100"/>':'')+
  '<c:axId val="101"/><c:axId val="102"/></c:barChart>'+
  '<c:catAx><c:axId val="101"/><c:scaling><c:orientation val="'+(chart.horizontal?'maxMin':'minMax')+'"/></c:scaling><c:axPos val="'+axisPositions[0]+'"/><c:tickLblPos val="low"/><c:crossAx val="102"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>'+
  '<c:valAx><c:axId val="102"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="'+axisPositions[1]+'"/><c:majorGridlines/><c:crossAx val="101"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>'+
  '</c:plotArea>'+(chart.series?'<c:legend><c:legendPos val="b"/><c:layout/></c:legend>':'')+'<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
}

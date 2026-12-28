import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const allocationSource=readFileSync(new URL('../public/civanta-workspace/allocation.js',import.meta.url),'utf8').split('function renderAllocationFields')[0];
const reportSource=readFileSync(new URL('../public/civanta-workspace/full-report.js',import.meta.url),'utf8').split('let getSavedCreditInputs')[0];
const build=runInNewContext(allocationSource+'\n'+reportSource+'\nbuildFullCivantaReport',{
 cvFormula:(f,v)=>({f,v}),hasScreeningLcfs:f=>['rd','bd','ethanol','rng'].includes(f),documentedLcfs:{}
});
function fixture({farm=false,method='none'}={}) {
 const inputs={volume:1000,upstream:10,km:100,kg:.04,ng:.1,kwh:.01,gasfactor:63,grid:400,truckfactor:100,chemicals:null,distribution:null,endUse:null,
  months:5,injected:100,methane:60,raw:1000,leak:2,biogasToUpgrading:900,upgrading:1,vent:0,flare:0,
  cows:10,dry:1,heifers:1,vs:7,dryvs:4,heifervs:3,bo:.24,drybo:.24,heiferbo:.17,other:2,othervs:3,otherbo:.17,otherStorage:80,otherMcf:.75,storage:80,dryStorage:80,heiferStorage:80,mcf:.75,dryMcf:.75,heiferMcf:.75,digester:'Enclosed Vessel',
  electricity:100,naturalGas:10,diesel:0,pipe:100};
 const gross=farm?{'Avoided baseline methane':-40,'Methane leakage / slip':5,'Grid electricity':4,'Process natural gas':3,'Diesel use':0,'Pipeline delivery':1}:
  {Upstream:10,Transport:.4,'Process heat':6.3,Electricity:4,'Chemicals and fugitives':null,'Fuel distribution':null,'End use':null};
 const controls=farm?['leak','power','gas','demand']:['power','rail','heat','tuning'];
 const settings={power:35,rail:65,heat:45,tuning:25,leak:35,gas:45,demand:25};
 const allocation={method,context:'iso',classification:'product',confirmed:true,fuelMass:1000,fuelPrice:1,products:[{name:'Co-product',mass:500,lhv:10,price:.5}],scope:['Process heat','Electricity']};
 const factor=method==='mass'?2/3:1;
 const evaluated=levels=>{
  const parts=Object.fromEntries(Object.entries(gross).filter(([,v])=>v!==null));
  for(const [stage,k] of [['Electricity','power'],['Grid electricity','power'],['Methane leakage / slip','leak'],['Process natural gas','gas'],['Pipeline delivery','demand']])if(stage in parts)parts[stage]*=1-levels[k]/100;
  if(!farm){parts.Transport*=1-levels.rail/100*.78;parts['Process heat']*=(1-levels.heat/100)*(1-levels.tuning/100);}
  if(method==='mass')parts['Co-product allocation adjustment']=-(parts['Process heat']+parts.Electricity)*(1-factor);
  return {parts,ci:Object.values(parts).reduce((a,b)=>a+b,0)};
 };
 const zero=Object.fromEntries(controls.map(k=>[k,0]));const before=evaluated(zero);
 return {plant:'Report regression',baseline:{kind:farm?'dairy':'generic',path:{id:'fixture',fuel:farm?'rng':'rd',feedstock:'Test feedstock',group:'Test fuel',name:'Test pathway',technology:'Test',energy:80.53},parts:before.parts,gross,ci:before.ci,energyMj:80530,volume:1000,unit:'US gallons',allocation:{factor,adjustment:method==='mass'?-(6.3+4)/3:0,shared:method==='mass'?10.3:0,shares:method==='mass'?{mass:factor}:{}}},inputs,allocation,controls,settings,
  labels:Object.fromEntries(controls.map(k=>[k,'Optimizer '+k])),target:null,finance:{confirmed:false,ready:false,cost:{}},
  fieldLabels:Object.fromEntries(Object.keys(inputs).map(k=>[k,['Inventory '+k,'unit']])),dairySections:[['Farm inventory',Object.keys(inputs)]],
  credit:{lcfs:{benchmark:80.17,share:50,price:75,eer:1,confirmed:false},rin:{year:2026,share:50,price:1,ev:1,confirmed:false},z45:{qty:123.45,base:40,opt:25,pwa:'no'}},referenceGroups:[],evaluate:evaluated};
}
const sheet=(book,name)=>book.find(s=>s.name===name);
const row=(book,name,label)=>sheet(book,name).rows.find(r=>r.cells[0]===label).cells;

test('dairy farm leakage and optimizer leakage have distinct input references',()=>{
 const book=build(fixture({farm:true}));const inputs=sheet(book,'Inputs').rows;
 const raw=inputs.findIndex(r=>r.cells[0]==='Inventory leak')+1;
 const setting=inputs.findIndex(r=>r.cells[0]==='Optimizer leak')+1;
 assert.notEqual(raw,setting);
 const leakage=row(book,'Calculation','Methane leakage / slip');
 assert(leakage[1].f.includes("'Inputs'!B"+raw));
 assert(!leakage[1].f.includes("'Inputs'!B"+setting));
 assert(leakage[4].f.includes("'Inputs'!B"+setting));
});
test('allocated stage and chart caches use the same fuel share exactly once',()=>{
 const run=fixture({method:'mass'});const book=build(run);const before=4*2/3,after=before*.65;
 assert.equal(row(book,'Calculation','Electricity')[3].v,before);
 assert.equal(row(book,'Calculation','Electricity')[4].v,after);
 const chart=sheet(book,'Calculation').chart;const electricity=chart.series.find(s=>s.name==='Electricity');
 assert.equal(electricity.values[0],before);assert.equal(electricity.values[1],after);assert.equal(chart.stacked,true);
});
test('complete sample credits export as conditional estimates without eligibility attestations',()=>{
 const book=build(fixture());
 for(const label of ['LCFS status','RIN status','45Z status'])assert.equal(row(book,'Regulatory credits',label)[1].v,'Conditional');
 assert.equal(row(book,'Regulatory credits','Annual RINs · baseline and scenario')[1].v,500);
 assert.equal(row(book,'Regulatory credits','Baseline tax credit')[1].v,5.43);
 assert.equal(row(book,'Regulatory credits','Scenario tax credit')[1].v,13.58);
 assert.match(row(book,'Regulatory credits','Baseline tax credit')[1].f,/,2\)/);
});
test('unsupported RIN year is not exported as a usable estimate',()=>{
 const run=fixture();run.credit.rin.year=2030;const book=build(run);
 assert.equal(row(book,'Regulatory credits','RIN status')[1].v,'Needs inputs');
 assert.equal(row(book,'Regulatory credits','Annual RINs · baseline and scenario')[1].v,'');
});

test('Free CI exports contain baseline data without paid worksheets or dangling references',()=>{
 const run=fixture({farm:true});run.pro=false;
 run.settings=Object.fromEntries(Object.keys(run.settings).map(key=>[key,0]));
 const book=build(run);
 assert.equal(book.length,9);
 for(const name of ['Optimization scenarios','Sensitivity analysis','Economic analysis','Regulatory credits'])assert(!book.some(s=>s.name===name));
 assert(!sheet(book,'Inputs').rows.some(r=>String(r.cells[0]).startsWith('Optimizer ')));
 assert.equal(sheet(book,'Calculation').chart.series.length,1);
 for(const s of book)for(const r of s.rows)for(const c of r.cells){
  if(!c?.f)continue;
  for(const [,name] of c.f.matchAll(/'([^']+)'!/g))assert(book.some(s=>s.name===name),c.f);
  for(const [,address] of c.f.matchAll(/'Inputs'!([A-Z]+\d+)/g)){
   const number=Number(address.match(/\d+/)[0]);
   assert(number<=sheet(book,'Inputs').rows.length,c.f);
  }
 }
});

test('all report variants open with copyright and data protection guidelines without shifting calculation rows',()=>{
 for(const farm of [false,true])for(const pro of [false,true]){
  const run=fixture({farm});run.pro=pro;
  if(!pro)run.settings=Object.fromEntries(Object.keys(run.settings).map(key=>[key,0]));
  const book=build(run);
  assert.equal(book[0].name,'Copyright & Data Protection');
  assert.equal(book.length,(pro?12:8)+(farm?1:0));
  for(const s of book)assert.match(s.rows[6].cells[0],/Global Bioenergy Watch.*Copyright & Data Protection/);
  assert.match(row(book,'Copyright & Data Protection','Participant data ownership')[1],/retain their rights/);
  assert.match(row(book,'Copyright & Data Protection','Workbook security')[1],/not password-protected/);
  assert.match(row(book,'Copyright & Data Protection','External AI and third parties')[1],/unapproved AI/);
  assert.equal(sheet(book,'Inputs').rows[9].cells[0],'Plant name');
 }
});

test('dairy baseline sheet separates categories and excludes other cattle from eligible methane',()=>{
 const run=fixture({farm:true});
 const book=build(run);
 const baseline=sheet(book,'Baseline Manure');
 assert.ok(baseline);
 const heifer=row(book,'Baseline Manure','Heifers');
 assert.ok(Math.abs(heifer[6].v-1*3*.17*.8*.75*5/12*365*.68/1000)<1e-10);
 const other=row(book,'Baseline Manure','Other cattle');
 assert.ok(other[6].v>0);
 assert.equal(other[7].v,0);
 const total=row(book,'Baseline Manure','Total baseline methane');
 assert.ok(Math.abs(total[6].v-total[7].v-other[6].v)<1e-10);
 assert.match(row(book,'Calculation','Avoided baseline methane')[1].f,/'Baseline Manure'!H/);
 assert.ok(!sheet(build(fixture()),'Baseline Manure'));
});

test('physical downstream inputs normalize emissions and reject incomplete activity groups',()=>{
 const stage=runInNewContext(allocationSource+'\ndownstreamStage',{});
 const v={chemical1Kg:.002,chemical1Ef:2000,fugitiveCo2Kg:.001,truckKm:100,truckFuelKg:.025,truckDeliveryEf:100,railKm:800,railFuelKg:.025,railDeliveryEf:20,marineKm:2000,marineFuelKg:.025,marineDeliveryEf:8,exhaustVehicle:3,exhaustEnergy:12,exhaustFossilCo2:0,exhaustCh4:.05,exhaustN2o:.02,exhaustCh4Gwp:28,exhaustN2oGwp:265};
 assert.equal(stage(v,0,true),5);
 assert.ok(Math.abs(stage(v,1,true)-1.05)<1e-10);
 assert.ok(Math.abs(stage(v,2,true)-6.7/12)<1e-10);
 assert.throws(()=>stage({truckKm:100},1,true),/Complete the activity/);
 assert.throws(()=>stage({...v,exhaustEnergy:0},2,true),/positive energy/);
 assert.equal(stage({chemicals:4},0,true),4);
 assert.equal(stage({},1,true),null);
 const run=fixture();
 Object.assign(run.inputs,v);
 const book=build(run);
 for(const label of ['Chemical input 1','Truck delivery distance','Rail delivery distance','Marine delivery distance','Vehicle / combustion type','Fuel energy consumed per activity'])assert.ok(row(book,'Inputs',label));
 for(const label of ['Chemicals and fugitives','Fuel distribution','End use'])assert.match(sheet(book,'Calculation').rows.find(r=>r.cells[0]===label&&r.cells[1]?.f).cells[1].f,/'Inputs'!/);
});

test('upstream field activity and multimodal transport use physical units',()=>{
 const {upstreamActivity,upstreamTransport}=runInNewContext(allocationSource+'\n({upstreamActivity,upstreamTransport})',{});
 assert.equal(upstreamActivity({upMethod:2,cropYield:10000,feedRate:.05,nitrogen:100,nitrogenEf:5000},true),2.5);
 assert.equal(upstreamActivity({upMethod:3,feedRate:.05,supplyPower:2,supplyPowerEf:400},true),40);
 assert.equal(upstreamTransport({upMode0:1,upKm0:100,upMass0:.05,upEf0:100,upMode1:2,upKm1:500,upMass1:.05,upEf1:20},true),1);
 assert.throws(()=>upstreamTransport({upMode0:1,upKm0:100},true),/Complete transport/);
});

test('e-SAF physical inventory, optimizer and workbook use the same explicit energy and carbon inputs',()=>{
 const model=runInNewContext(allocationSource+'\n({esafExample,validateEsaf,esafPower,esafElectricity,esafUpstream,esafEndUse,haulTonneKm,esafCarbonAdjustment,esafCarbonBalance})',{});
 const v={...model.esafExample,esafH2Ef:100,esafCo2Ef:25,esafCreditEvidence:'Test atmospheric carbon balance'};
 model.validateEsaf(v);
 assert.ok(Math.abs(model.esafPower(v)-.665)<1e-12);
 assert.ok(Math.abs(model.esafElectricity(v)-13.3)<1e-12);
 assert.equal(model.esafUpstream(v),5);
 assert.equal(model.esafEndUse(v),73.5);
 assert.equal(model.esafCarbonBalance(v),0);
 assert.equal(model.esafCarbonAdjustment(v),-80);
 assert.equal(model.esafCarbonAdjustment({...v,esafCarbonMode:1}),0);
 assert.equal(model.esafCarbonAdjustment({...v,esafCarbonSource:3,esafCarbonMode:3,esafCredit:70}),-70);
 assert.equal(model.esafCarbonAdjustment({...v,esafProcessCo2:2,esafCoproductCo2:5}),-75);
 assert.equal(model.haulTonneKm(v),0);
 assert.throws(()=>model.validateEsaf({...v,esafCarbonMode:3,esafCredit:74}),/cannot exceed/);
 assert.throws(()=>model.validateEsaf({...v,esafProcessCo2:0}),/does not reconcile/);
 assert.throws(()=>model.validateEsaf({...v,esafCarbonSource:3}),/direct air capture only/);
 assert.throws(()=>model.validateEsaf({...v,esafCarbonSource:4,esafCarbonMode:3,esafCredit:70}),/Unverified/);
 assert.throws(()=>model.validateEsaf({...v,esafCreditEvidence:''}),/evidence/);
 assert.throws(()=>model.validateEsaf({...v,esafH2Kg:undefined}),/nonnegative/);
 assert.throws(()=>model.validateEsaf({...v,esafCo2Source:''}),/source/);
 const run=fixture();
 run.inputs=v;
 const gross={Upstream:5,Transport:0,'Process heat':0,Electricity:13.3,'Chemicals and fugitives':null,'Fuel distribution':null,'End use':73.5,'Feedstock-derived process CO₂':7,'Captured carbon uptake':-80};
 run.baseline.path={...run.baseline.path,id:'saf-ptl',fuel:'saf',name:'e-SAF'};
 run.baseline.gross=gross;run.baseline.parts=gross;run.baseline.ci=18.8;
 run.evaluate=levels=>{const parts={...gross,Electricity:13.3*(1-levels.power/100)};return {parts,ci:5+parts.Electricity+.5};};
 const book=build(run);
 for(const label of ['Hydrogen consumed','Captured CO₂ consumed','Electrolysis and H₂ conditioning electricity','Capture and CO₂ conditioning electricity','Carbon accounting method','Feedstock-derived process carbon released as CO₂','Carbon exported in non-SAF outputs','Manual retained-carbon adjustment'])assert.ok(row(book,'Inputs',label));
 for(const label of ['Upstream','Electricity','End use','Feedstock-derived process CO₂','Captured carbon uptake']){
  const cell=sheet(book,'Calculation').rows.find(r=>r.cells[0]===label&&r.cells[1]?.f).cells[1];
  assert.match(cell.f,/'Inputs'!/);
  assert.equal(cell.v,gross[label]);
  assert.ok(!cell.f.includes('undefined'));
 }
 assert.equal(row(book,'Calculation','Total baseline CI')[1].v,18.8);
 assert.ok(Math.abs(row(book,'Calculation','Selected scenario CI')[1].v-(5+13.3*.65+.5))<1e-12);
 for(const sh of book)for(const r of sh.rows)for(const c of r.cells)if(c?.f)assert.ok(!c.f.includes('undefined'),sh.name+': '+c.f);
});

test('live CIvanta catalog retains all 84 unique pathways and upgrades the existing PtL route',()=>{
 const calculator=readFileSync(new URL('../public/civanta-workspace/calculator.js',import.meta.url),'utf8');
 const catalog=runInNewContext(calculator.split('\n')[0]+'\nCATALOG',{});
 assert.equal(catalog.length,84);assert.equal(new Set(catalog.map(p=>p.id)).size,84);
 const route=catalog.find(p=>p.id==='saf-ptl');
 assert.match(route.technology,/e-SAF/);assert.equal(route.fuel,'saf');assert.equal(route.ci,null);
 const extract=(start,end)=>calculator.slice(calculator.indexOf(start),calculator.indexOf(end));
 const source=allocationSource+'\n'+calculator.split('\n')[0]+'\n'+
  'let sel={id:"saf-ptl"},generic={...esafExample},allocation=newAllocation();\n'+
  extract('const standardFuelSource','function requiredInventoryFields')+
  extract('function validate(obj,fields)','function computeDairy()')+
  extract('function inputError','const CIVANTA_ENGINE_VERSION')+
  extract('function scenarioFor','const OPT_LABELS')+
  '\n({computeGeneric,scenarioFor,change:(v)=>generic={...generic,...v}})';
 const engine=runInNewContext(source,{});
 const baseline=engine.computeGeneric();
 assert.ok(Math.abs(baseline.ci-15.8)<1e-12);
 assert.ok(Math.abs(baseline.kwh-.665)<1e-12);
 assert.equal(baseline.energyMj,135e6);
 assert.ok(Math.abs(engine.scenarioFor(baseline,{power:50,rail:0,heat:0,tuning:0}).ci-9.15)<1e-12);
 engine.change({grid:400});
 assert.ok(Math.abs(engine.computeGeneric().ci-268.5)<1e-12);
 engine.change({grid:20,esafCarbonMode:1});
 assert.ok(Math.abs(engine.computeGeneric().ci-95.8)<1e-12);
 engine.change({esafCarbonMode:2,esafH2Kg:undefined});
 assert.throws(()=>engine.computeGeneric(),/nonnegative/);
});

test('workbook rail cost reads every transport leg when no single distance was saved',()=>{
 const run=fixture();
 Object.assign(run.inputs,{km:null,kg:null,truckfactor:null,upMode0:1,upKm0:80,upMass0:.044,upEf0:100,upMode1:2,upKm1:300,upMass1:.05,upEf1:22});
 const book=build(run),inputs=sheet(book,'Inputs').rows;
 const at=label=>"'Inputs'!B"+(inputs.findIndex(r=>r.cells[0]===label)+1);
 const scenarios=sheet(book,'Economic analysis').rows.filter(r=>r.cells.length===13&&r.cells[8]?.f);
 assert.ok(scenarios.length>0);
 for(const r of scenarios)for(const leg of [1,2])assert.ok(r.cells[8].f.includes(at('Leg '+leg+' distance')+'*'+at('Leg '+leg+' feedstock mass')+'/1000'));
});

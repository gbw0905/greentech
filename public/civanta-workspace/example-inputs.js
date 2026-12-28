/**
 * "Load example". Builds one plant per pathway and fills only the blank fields: what the
 * member entered stays, and values that depend on it are worked out from it.
 * Plain arithmetic, no AI: the same entries always give the same example.
 */

// Where a plant on each feedstock usually is, and how the feedstock reaches it.
// [electricity region, haul mode (upstreamModes), km, plant size against its fuel's usual, hauled from fields around the plant]
const exampleSites = {
 'Corn grain': ['United States',1,80,1.3,true], 'Sorghum grain': ['United States',1,95,.8,true],
 'Wheat grain': ['France',1,120,.9,true], 'Sugarcane': ['Brazil',1,25,1.1,true],
 'Corn stover': ['United States',1,65,.6,true], 'Sugar beet': ['Germany',1,30,.3,true],
 'Molasses': ['Thailand',1,60,.35], 'Cassava starch': ['Thailand',1,75,.4,true],
 'Forest residues': ['Canada',1,95,.5,true], 'Woody biomass': ['Canada',1,110,1.2,true],
 'Biomass': ['Finland',1,100,.7,true], 'Agricultural residues': ['Denmark',1,40,.55,true],
 'Municipal solid waste': ['United States',1,45,.25], 'Industrial waste gas': ['Belgium',1,0,.4],
 'Starch / sugar': ['United States',1,90,.65,true],
 'Soybean oil': ['United States',2,640,1.2], 'Canola oil': ['Canada',2,1200,1],
 'Rapeseed oil (non-canola)': ['Germany',2,450,.95], 'Sunflower oil': ['France',1,300,.6],
 'Palm oil': ['Malaysia',1,140,1.1], 'Palm oil / PFAD': ['Singapore',3,1300,1.6],
 'Carinata oil (intermediate crop)': ['United States',1,380,.45], 'Camelina oil (intermediate crop)': ['United States',2,1500,.5],
 'Pennycress oil (intermediate crop)': ['United States',1,190,.4], 'Cottonseed oil': ['Turkey',1,240,.35],
 'Used cooking oil': ['United States',1,320,.7], 'Tallow': ['United States',2,900,.85],
 'Tallow / animal fats': ['United States',2,1000,.75], 'Poultry fat': ['United States',1,170,.55],
 'Brown grease / trap grease': ['United States',1,130,.15], 'Distillers corn oil': ['United States',1,210,.65],
 'Distillers sorghum oil': ['United States',1,260,.3], 'Lipid feedstocks': ['United States',2,700,.5],
 'Waste oils': ['Netherlands',4,450,.8],
 'Ethanol': ['United States',2,1100,.9], 'Corn-derived ethanol': ['United States',2,500,1.4],
 'Sorghum-derived ethanol': ['United States',2,560,.7], 'Sugarcane ethanol': ['Brazil',1,260,1],
 'Landfill gas': ['United States',1,0,2.4], 'Wastewater sludge': ['United Kingdom',1,0,.5],
 'Food waste': ['Denmark',1,0,1.2], 'Swine manure': ['United States',1,0,.6],
 'Mixed food waste + manure': ['United States',1,35,.8], 'Renewable natural gas': ['United States',1,0,1.5],
 'Natural gas': ['United States',1,0,6], 'Water + electricity': ['Norway',1,0,.5],
 'Wind-powered water + electricity': ['Denmark',1,0,.35], 'Solar-powered water + electricity': ['Spain',1,0,.2],
 'Renewable H₂ + captured CO₂': ['Iceland',1,0,.1]
};
// A usual plant for each fuel, in the form's own production unit.
const exampleVolumes = {ethanol:50e6, bd:30e6, rd:120e6, saf:40e6, rng:250000, h2:8e6, other:20e6, solid:120e6};
// Per hectare: feedstock yield (kg), then kg N, P₂O₅ and K₂O, then litres of diesel.
// Last, kg feedstock per MJ fuel; oils use their fuel's usual figure.
const exampleCrops = {
 'Corn grain': [11000,165,65,70,45,.113], 'Sorghum grain': [4500,85,35,30,35,.115],
 'Wheat grain': [7200,170,45,40,60,.118], 'Sugarcane': [75000,80,40,110,160,.55],
 'Sugar beet': [75000,110,60,120,120,.46], 'Cassava starch': [6000,60,40,80,45,.078],
 'Soybean oil': [620,4,30,45,35], 'Canola oil': [900,110,35,15,35],
 'Rapeseed oil (non-canola)': [1500,180,50,60,75], 'Sunflower oil': [1000,60,35,40,50],
 'Palm oil': [3700,110,50,230,60], 'Palm oil / PFAD': [3700,110,50,230,60],
 'Carinata oil (intermediate crop)': [850,90,40,30,35], 'Camelina oil (intermediate crop)': [500,60,25,20,30],
 'Pennycress oil (intermediate crop)': [480,60,25,20,30]
};
// g CO₂e per unit of each upstream activity. Electricity uses the form's own grid factor.
const exampleActivityFactors = {nitrogen:4500, phosphate:1200, potash:600, pesticide:12000, lime:440,
 farmDiesel:3200, irrigation:300, soilN2o:273000, landUse:1000, supplyDiesel:3200, supplyHeat:63};
const exampleByFuel = {
 // Illustrative operating assumptions for testing each fuel family.
 ethanol: {ng: .30, kwh: .018, kg: .045, fixed: 25},
 bd: {ng: .045, kwh: .003, kg: .028, fixed: 18},
 rd: {ng: .025, kwh: .004, kg: .030, fixed: 20},
 saf: {ng: .13, kwh: .015, kg: .033, fixed: 24},
 rng: {ng: .015, kwh: .008, kg: .20, fixed: 12},
 h2: {ng: 0, kwh: 55/120, kg: .08, fixed: 2},
 other: {ng: .08, kwh: .012, kg: .08, fixed: 20},
 solid: {ng: .025, kwh: .006, kg: .078, fixed: 11}
};
const exampleOverrides = {
 'rd-brown-grease': {ng: .06, kwh: .009, kg: .039, fixed: 13},
 'saf-hefa-dso': {fixed: 8}, 'rd-dso': {fixed: 10}, 'rd-poultry': {fixed: 14},
 'biodiesel-brown-grease': {ng: .08, kwh: .006, kg: .037, fixed: 12},
 'biodiesel-dso': {fixed: 10}, 'biodiesel-poultry': {fixed: 13},
 'biodiesel-cottonseed': {kwh: .0012, fixed: 22},
 'ethanol-cassava': {ng: .27, kwh: .016},
 'ethanol-molasses': {ng: .25, kwh: .014, kg: .195},
 'ethanol-forest': {ng: 0, kwh: .010, kg: .11, fixed: 14},
 'ethanol-waste-gas': {ng: .05, kwh: .030, fixed: 8},
 'rng-swine': {fixed: -35},
 'rng-codigestion': {kg: .27, fixed: -10},
 'h2-wind': {grid: 12, source: 4},
 'h2-solar': {grid: 40, source: 3},
 'h2-smr-ccs': {ng: .42, kwh: .017, fixed: 5},
 // These two run on electricity, which the screening catalog keeps inside its total.
 'h2-electrolysis': {kwh: 55/120}, 'e-methanol': {kwh: .52},
 // Residue plants make most of their own heat and power.
 'saf-ft-cornstover': {ng: 0, kwh: .003, kg: .11},
 'saf-ft-agresidue': {ng: 0, kwh: .004, kg: .10},
 'msw-methanol': {kg: .15, ng: .04, fixed: 12},
 'marine-rd': {kg: .033, ng: .04, kwh: .006},
 'wood-pellets': {lhv: 17}, 'torrefied-pellets': {lhv: 21}, 'ag-briquettes': {lhv: 15},
 'pyrolysis-oil': {lhv: 16}, 'rlpg': {lhv: 46}, 'biobutanol': {lhv: 33}
};
// By upstreamModes: g CO₂e/tonne-km, and a usual distance when the member picks another mode.
const exampleFreight = [null,[100,120],[22,900],[8,6000],[30,450],[10,500],[60,200]];
// By the form's own "source" lists. Null is the region's published mix.
const examplePowerFactors = [null,null,null,40,12,24,12,null,null];
const exampleGasFactors = [63,63,63,30,15,75,5,null,63];

const exampleRound = value => Number(value.toPrecision(6));
const exampleBetween = (value,low,high) => Math.min(high,Math.max(low,value));
const exampleEntered = value => value !== undefined && value !== null && value !== '' && !Number.isNaN(value);

/** What the member entered: everything in the form except what an example put there. */
function enteredValues(form) {
 return Object.fromEntries(Object.entries(form).filter(([key,value]) =>
  !key.startsWith('_') && exampleEntered(value) && form._filled?.[key] !== value));
}

/** The newest published lifecycle factor for a place; a listed grid region also matches by its full name. */
function examplePower(region) {
 const name = String(region).trim().toLowerCase();
 const found = electricityCatalog.filter(record => record.region.toLowerCase() === name);
 const lifecycle = found.filter(record => record.boundary.startsWith('Lifecycle'));
 return (lifecycle.length ? lifecycle : found).reduce((best,record) => !best || record.year > best.year ? record : best, null);
}

/** The pathway's own example plant, before the member's entries are considered. */
function examplePlant(path) {
 const [region,mode,km,size,fields] = exampleSites[path.feedstock];
 const study = pathwayInventory[path.id]?.find(item => Object.keys(item.inputs).length)?.inputs || {};
 const catalog = path.status === 'existing-screening';
 const own = exampleOverrides[path.id] || {};
 // Hydrotreating to jet fuel needs less gas and power than the other SAF routes.
 const family = {...exampleByFuel[path.fuel], ...(path.technology === 'HEFA' ? {ng: .07, kwh: .007} : {})};
 const power = own.grid || study.grid ? null : examplePower(region);
 const plant = {
  volume: Number((exampleVolumes[path.fuel] * size).toPrecision(2)), region, mode, km, fields, power,
  gasfactor: 63, freight: exampleFreight[mode][0], ...family,
  ...(catalog ? {ng: path.gas, kwh: path.kwh, kg: path.kg} : {}), ...own, ...study
 };
 plant.grid ??= power.value;
 if (study.truckfactor) Object.assign(plant,{mode: 1, freight: study.truckfactor});
 if (!plant.km || !plant.kg) plant.km = plant.kg = 0;
 const modeled = plant.ng * plant.gasfactor + plant.kwh * plant.grid + plant.kg * plant.km * plant.freight / 1000;
 const published = pathwayInventory[path.id]?.find(item => item.result?.unit === 'g CO₂e/MJ')?.result.value;
 // The rest of the pathway's published or catalog CI, so nothing modeled above counts twice.
 if (catalog) plant.fixed = own.kwh ? path.ci - modeled : path.ci - path.gas * 63 - path.kwh * 400 - path.kg * 50;
 else if (published && study.fixed === undefined) plant.fixed = published - modeled;
 return plant;
}

/** Fills each haul the member started, or the first one. */
function exampleHauls(entered,plant,put,mass) {
 const started = upstreamLegs.filter(keys => keys.some(key => entered[key] != null));
 const area = plant.fields && entered.volume > 0
  ? exampleBetween(Math.sqrt(entered.volume / plant.volume),.5,3) : 1;
 for (const [modeKey,kmKey,massKey,factorKey] of started.length ? started : [upstreamLegs[0]]) {
  const km = entered[kmKey], factor = entered[factorKey];
  const guess = factor > 0 ? factor >= 60 ? 1 : factor >= 26 ? 4 : factor >= 15 ? 2 : 3
   : km > 5000 ? 3 : km > 1000 && plant.mode === 1 ? 2 : plant.mode;
  const mode = put(modeKey,guess);
  const [usualFactor,usualKm] = exampleFreight[mode] || exampleFreight[1];
  // A bigger plant draws its crop from a wider circle.
  put(kmKey,mode === plant.mode && (plant.km || !started.length) ? exampleRound(Math.round(plant.km * area)) : usualKm);
  put(massKey,exampleRound(mass));
  put(factorKey,mode === plant.mode ? plant.freight : usualFactor);
 }
}

/** Process heat and power. A source or region the member chose decides the factor. */
function exampleEnergy(entered,plant,put) {
 let grid = entered.grid;
 if (grid == null) {
  const source = entered.powerSource;
  const chosen = entered.powerRegion ? examplePower(entered.powerRegion) : null;
  const record = chosen || plant.power;
  const fixed = examplePowerFactors[source] ?? null;
  grid = put('grid',exampleRound(fixed ?? (entered.powerRegion || source ? record?.value : null) ?? plant.grid));
  if (record && exampleRound(record.value) === grid && (!entered.powerRegion || chosen)) {
   put('powerRegion',record.region);
   put('powerSource',record.source);
   put('powerReference',record.group + ' | ' + record.year + ' | ' + record.boundary + ' ' + record.url);
  } else if (plant.source && fixed === null && !entered.powerRegion) put('powerSource',plant.source);
 }
 put('gasfactor',exampleRound(entered.gasSource === 7 ? grid / 3.6 : exampleGasFactors[entered.gasSource] ?? plant.gasfactor));
 return grid;
}

function exampleFuelMass(path,entered,plant) {
 const lhv = entered.lhv > 0 ? entered.lhv : plant.lhv ||
  ({ethanol:26.8,bd:37.5,rd:44,saf:43.2,rng:47,h2:120}[path.fuel] ?? (/methanol/.test(path.id) ? 19.9 : 40));
 return exampleRound(1 / lhv);
}

/** Optional stages stay blank until the member starts one; then the rest of that group is filled. */
function exampleDownstream(path,entered,plant,put) {
 const energy = entered.exhaustEnergy > 0 ? entered.exhaustEnergy : null;
 const vehicle = entered.exhaustVehicle ?? ({ethanol:1,saf:7,other:6,solid:8}[path.fuel] ?? 3);
 const perKm = energy ?? [1,2.2,3.2,11,15,200,1500,150,1][vehicle] ?? 1;
 const mass = exampleFuelMass(path,entered,plant);
 const usual = {
  chemical1Kg:.001, chemical1Ef:1500, chemical2Kg:.0005, chemical2Ef:1000,
  fugitiveCh4Kg:.00001, fugitiveCh4Ef:29800, fugitiveN2oKg:1e-7, fugitiveN2oEf:273000, fugitiveCo2Kg:0,
  truckKm:130, truckFuelKg:mass, truckDeliveryEf:100, railKm:1100, railFuelKg:mass, railDeliveryEf:22,
  marineKm:7000, marineFuelKg:mass, marineDeliveryEf:8,
  exhaustEnergy:perKm, exhaustFossilCo2:0, exhaustCh4:exampleRound(perKm * .001), exhaustN2o:exampleRound(perKm * .0005),
  exhaustCh4Gwp:29.8, exhaustN2oGwp:273
 };
 const reference = {exhaustVehicle: vehicle};
 let counted = 0;
 downstreamGroups.forEach(([,,groups],index) => {
  if (index === 2 && isEsaf(path)) return;
  const stage = {};
  for (const group of groups) {
   if (!group.some(key => entered[key] != null) && !(index === 2 && entered.exhaustVehicle)) continue;
   for (const key of group) { stage[key] = usual[key]; put(key,usual[key]); }
   if (index === 2) put('exhaustVehicle',vehicle);
  }
  if (Object.keys(stage).length) counted += downstreamStage({...reference,...stage},index) || 0;
 });
 return counted;
}

/** Cultivation or collection activity, for a member who picked that method over a single upstream figure. */
function exampleActivity(path,entered,put,grid,rate) {
 const factor = key => ['farmPower','supplyPower'].includes(key) ? grid : exampleActivityFactors[key];
 const pair = (key,amount) => { put(key,exampleRound(amount)); put(key + 'Ef',factor(key)); };
 put('feedRate',exampleRound(rate));
 if (entered.upMethod === 3) {
  pair('supplyDiesel',.006);
  pair('supplyPower',.02);
  pair('supplyHeat',.3);
  return;
 }
 const [usualYield,nitrogen,phosphate,potash,diesel] = exampleCrops[path.feedstock];
 const crop = put('cropYield',usualYield);
 const better = crop > 0 ? exampleBetween(crop / usualYield,.5,2) : 1;
 pair('nitrogen',nitrogen * better);
 pair('phosphate',phosphate * better);
 pair('potash',potash * better);
 pair('farmDiesel',diesel);
 // IPCC Tier 1, direct and indirect, plus a little from crop residues.
 pair('soilN2o',(entered.nitrogen ?? nitrogen * better) * .0208 + .5);
 for (const [key,amount] of Object.entries({pesticide:2,lime:300,farmPower:50,irrigation:500,landUse:0}))
  if (entered[key] != null || entered[key + 'Ef'] != null) pair(key,amount);
}

/** e-SAF: the CO₂ supplied must equal the CO₂ burned, vented and exported. */
function exampleEsaf(entered,put) {
 const input = entered.esafCo2Kg, out = put('esafCoproductCo2',esafExample.esafCoproductCo2);
 const vented = entered.esafProcessCo2;
 const burned = put('esafCombustion',input != null && vented != null
  ? exampleRound(Math.max(0,input * 1000 - vented - out)) : esafExample.esafCombustion);
 const released = put('esafProcessCo2',input != null
  ? exampleRound(Math.max(0,input * 1000 - burned - out)) : esafExample.esafProcessCo2);
 const supplied = put('esafCo2Kg',(burned + released + out) / 1000);
 // Only air-captured CO₂ can use the atmospheric balance.
 const source = put('esafCarbonSource',entered.esafCarbonMode === 3 ? 2 : 1);
 const mode = put('esafCarbonMode',source === 1 ? 2 : source === 2 ? 3 : 1);
 const credit = exampleRound(Math.max(0,Math.min(supplied * 1000 - out,burned)));
 put('esafCredit',mode === 3 ? credit : 0);
 put('esafCo2Source',['','Illustrative direct air capture','Illustrative biogenic point source',
  'Illustrative industrial point source','Illustrative unverified source'][source]);
 put('esafCo2Power',source === 1 ? esafExample.esafCo2Power : .3);
 if (mode === 2) put('esafCreditEvidence',`Illustrative DAC screening: ${exampleRound(supplied * 1000)} g atmospheric CO₂ supplied, ${burned} g combusted and ${released} g process CO₂ returned to air per MJ. No credit for storage or co-products. Not facility certification.`);
 if (mode === 3) put('esafCreditEvidence',`Illustrative retained-carbon screening: ${entered.esafCredit ?? credit} g CO₂ per MJ held in the fuel until combustion. Not facility certification.`);
 for (const key of ['esafH2Source','esafH2Kg','esafH2Ef','esafCo2Ef','esafH2Power','esafNonCo2','upstream','kwh','ng']) put(key,esafExample[key]);
 put('volume',esafExample.volume);
}

/** The form with its blanks filled. `_filled` holds what the example added, by field. */
function fillWithExample(path,form) {
 const entered = enteredValues(form);
 // Older copies of the first haul, which the form now keeps as a transport leg.
 for (const key of ['km','kg','truckfactor']) delete entered[key];
 const filled = {};
 const put = (key,value) => {
  if (entered[key] != null) return entered[key];
  return filled[key] = value;
 };
 if (isEsaf(path)) {
  const plant = {mode:1, km:0, kg:0, freight:100, grid:esafExample.grid, gasfactor:esafExample.gasfactor, power:null};
  exampleEsaf(entered,put);
  const hauled = upstreamLegs.some(keys => keys.some(key => entered[key] != null));
  exampleHauls(entered,plant,put,hauled ? (entered.esafCo2Kg ?? .08) : 0);
  exampleEnergy(entered,plant,put);
  exampleDownstream(path,entered,plant,put);
 } else {
  const plant = examplePlant(path);
  const legacy = form._mode === 'legacy';
  const method = legacy ? 1 : entered.upMethod || 1;
  const crop = method === 2 ? exampleCrops[path.feedstock] : null;
  put('volume',exampleRound(plant.volume));
  if (plant.lhv) put('lhv',plant.lhv);
  put('ng',exampleRound(plant.ng));
  put('kwh',exampleRound(plant.kwh));
  const grid = exampleEnergy(entered,plant,put);
  // The same feedstock is fed and hauled, so one entry gives the other.
  const hauled = upstreamLegs.some(keys => keys.some(key => entered[key] != null));
  const usual = crop ? crop[5] ?? exampleByFuel[path.fuel].kg
   : plant.kg || (hauled || method > 1 ? exampleByFuel[path.fuel].kg : 0);
  const moved = upstreamLegs.map(keys => entered[keys[2]]).find(value => value > 0);
  const rate = method > 1 && entered.feedRate > 0 ? entered.feedRate : moved ?? usual;
  exampleHauls(entered,plant,put,rate);
  const counted = legacy ? 0 : exampleDownstream(path,entered,plant,put);
  if (method === 1) {
   const rest = plant.fixed - counted;
   put(legacy ? 'fixed' : 'upstream',exampleRound(plant.fixed >= 0 ? Math.max(0,rest) : rest));
  // Waste and residues have no field to describe, so that choice stays with the member.
  } else if (crop || method === 3) exampleActivity(path,entered,put,grid,rate);
 }
 const values = {...entered,...filled};
 const [,km,kg,factor] = upstreamLegs.find(keys => keys.some(key => values[key] != null));
 return {...values, km:values[km], kg:values[kg], truckfactor:values[factor],
  ...(form._sources ? {_sources:form._sources} : {}), _mode:form._mode || 'detailed', _example:true, _filled:filled};
}

const dairyExample = {cows:3351,dry:449,heifers:142,vs:7.0448,dryvs:3.80304,heifervs:3.43508,bo:.24,drybo:.24,heiferbo:.17,other:0,othervs:0,otherbo:0,otherStorage:0,otherMcf:0,months:5,storage:82.17,dryStorage:82.17,heiferStorage:82.17,mcf:.75,dryMcf:.75,heiferMcf:.75,digester:'Enclosed Vessel',raw:53421950,methane:58.53,leak:2,vent:0,flare:96167.25,biogasToUpgrading:51171132,upgrading:1.5,injected:28774.45,pipe:2376,grid:500.09,electricity:1299297.89,naturalGas:14961.75,diesel:0};

/** The dairy form with its blanks filled: gas follows the herd, and energy follows the gas. */
function fillDairyWithExample(form) {
 const entered = enteredValues(form), usual = dairyExample, filled = {};
 const put = (key,value) => {
  if (entered[key] != null) return entered[key];
  return filled[key] = value;
 };
 const ratio = (value,base) => value > 0 ? value / base : null;
 const months = put('months',usual.months), time = ratio(months,usual.months) ?? 1;
 for (const key of ['vs','dryvs','heifervs','bo','drybo','heiferbo','storage','dryStorage','heiferStorage','mcf','dryMcf','heiferMcf','digester','methane','leak','upgrading','vent','pipe','grid','diesel']) put(key,usual[key]);
 const gasShare = (raw,methane,loss) => raw * methane * (100 - loss);
 const sold = ratio(entered.injected,usual.injected * gasShare(1,entered.methane ?? usual.methane,entered.upgrading ?? usual.upgrading) / gasShare(1,usual.methane,usual.upgrading));
 const gas = ratio(entered.raw,usual.raw) ?? ratio(entered.biogasToUpgrading,usual.biogasToUpgrading) ?? sold;
 const herd = ratio(entered.cows,usual.cows) ?? ratio(entered.dry,usual.dry) ?? ratio(entered.heifers,usual.heifers) ?? (gas === null ? 1 : gas / time);
 for (const key of ['cows','dry','heifers']) put(key,Math.round(usual[key] * herd));
 const others = put('other',0);
 for (const [key,value] of [['othervs',3.4],['otherbo',.17],['otherStorage',usual.storage],['otherMcf',usual.mcf]]) put(key,others > 0 ? value : 0);
 // Manure the herd leaves for the digester, against the example herd's.
 const manure = d => DAIRY_HERD.slice(0,3).reduce((total,[head,solids,potential,storage]) => total + d[head] * d[solids] * d[potential] * d[storage],0);
 const scale = gas ?? (manure({...filled,...entered}) / manure(usual) || 1) * time;
 const near = value => Number(value.toFixed(2));
 const raw = put('raw',near(usual.raw * scale));
 const flare = put('flare',near(usual.flare * scale));
 const vent = entered.vent ?? usual.vent;
 const upgraded = put('biogasToUpgrading',near(Math.max(0,Math.min(raw * usual.biogasToUpgrading / usual.raw,raw - vent - flare))));
 const methane = entered.methane ?? usual.methane, slip = entered.upgrading ?? usual.upgrading;
 put('injected',near(usual.injected * gasShare(upgraded,methane,slip) / gasShare(usual.biogasToUpgrading,usual.methane,usual.upgrading)));
 put('electricity',near(usual.electricity * upgraded / usual.biogasToUpgrading));
 put('naturalGas',near(usual.naturalGas * raw / usual.raw));
 const {_filled,...rest} = form;
 return {...rest,...filled,_example:true,_filled:filled};
}

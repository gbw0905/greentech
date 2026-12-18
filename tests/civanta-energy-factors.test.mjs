import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
for(const file of ['global-electricity-data.js','energy-factors.js'])vm.runInContext(fs.readFileSync(new URL('../public/civanta-workspace/'+file,import.meta.url),'utf8'),context);
const evaluate=code=>vm.runInContext(code,context);
test('global dataset preserves real country/year rows and correct units',()=>{
 assert.equal(evaluate('Object.keys(globalElectricityData).length'),235);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="Brazil"&&r.year===2024).value'),106.06);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="China"&&r.year===2025).value'),525.34);
 assert.ok(evaluate('electricityCatalog.every(r=>Number.isFinite(r.value)&&r.value>=0)'));
});
test('regional grid factor conversion and CO2/CO2e scope are preserved',()=>{
 assert.ok(Math.abs(evaluate('electricityCatalog.find(r=>r.region==="United States / CAMX").value')-429.983*.45359237)<1e-8);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="Canada / Alberta"&&r.year===2026).value'),438);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="China / Sichuan").value'),156.4);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="Germany"&&r.group.includes("EEA")).value'),329);
 assert.equal(evaluate('electricityCatalog.find(r=>r.region==="Brazil / National interconnected system").value'),38.5);
});
test('partial grid selection requires explicit acknowledgement and preserves unrelated inventory',()=>{
 assert.equal(evaluate('var v={ng:0.3,grid:100}; applyEnergyReference(v,"power",electricityCatalog.find(r=>r.region==="China / National"))'),false);
 assert.equal(evaluate('v.grid'),100);
 assert.equal(evaluate('applyEnergyReference(v,"power",electricityCatalog.find(r=>r.region==="China / National"),{ack:true})'),true);
 assert.equal(evaluate('v.grid'),530.6);
 assert.equal(evaluate('v.ng'),.3);
 assert.match(evaluate('v.powerReference'),/CO₂ only/);
});
test('gas lifecycle factors preserve basis and do not allow upstream double counting',()=>{
 assert.equal(evaluate('var gas={kwh:.1}; var uk=gasCatalog.find(r=>r.region==="UK natural gas (net CV)"); applyEnergyReference(gas,"gas",uk,{upstream:5,upstreamRef:"test"})'),false);
 assert.equal(evaluate('applyEnergyReference(gas,"gas",uk)'),true);
 assert.ok(Math.abs(evaluate('gas.gasfactor')-65.4055555556)<1e-7);
 assert.match(evaluate('gas.gasReference'),/LHV/);
 assert.equal(evaluate('gas.kwh'),.1);
 assert.ok(evaluate('gasCatalog.find(r=>r.region==="United States / Rocky Mountain").value > gasCatalog.find(r=>r.region==="United States / Northeast").value'));
});
test('volumetric Canada gas requires heating value and basis; additional factor requires source',()=>{
 assert.equal(evaluate('var ca=gasCatalog.find(r=>r.region==="Canada / Ontario / Marketable"); applyEnergyReference(gas,"gas",ca,{ack:true})'),false);
 assert.equal(evaluate('applyEnergyReference(gas,"gas",ca,{ack:true,cv:38,basis:"HHV",upstream:6})'),false);
 assert.equal(evaluate('applyEnergyReference(gas,"gas",ca,{ack:true,cv:38,basis:"HHV",upstream:6,upstreamRef:"supplier HHV"})'),true);
 assert.ok(Math.abs(evaluate('gas.gasfactor')-(1921/38+6))<1e-9);
 assert.match(evaluate('gas.gasReference'),/38 MJ\/m³ \(HHV\).*supplier HHV/);
});

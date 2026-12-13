import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requestExcelConsent} from '../public/civanta-workspace/excel-consent.mjs';

test('Excel consent requires a checked box, resets and handles cancellation',async()=>{
 const prior=globalThis.document;
 let current;
 function element(){
  const events={};
  return {
   checked:false,disabled:true,style:{},setAttribute(){},
   addEventListener(name,fn){events[name]=fn;},
   emit(name){events[name]?.({preventDefault(){}});}
  };
 }
 globalThis.document={
  body:{append(dialog){current=dialog;}},
  createElement(){
   const checkbox=element(),submit=element(),cancel=element(),form=element(),dialog=element();
   form.querySelector=selector=>selector==='input'?checkbox:submit;
   dialog.querySelector=selector=>selector==='form'?form:cancel;
   dialog.showModal=()=>{};
   dialog.close=(value='')=>{dialog.returnValue=value;dialog.emit('close');};
   dialog.remove=()=>{};
   Object.assign(dialog,{checkbox,submit,cancel,form});
   return dialog;
  }
 };
 try{
  const first=requestExcelConsent();
  assert.equal(current.checkbox.checked,false);
  assert.equal(current.submit.disabled,true);
  current.form.emit('submit');
  assert.equal(current.returnValue,undefined);
  assert.equal(await requestExcelConsent(),false);
  current.checkbox.checked=true;
  current.checkbox.emit('change');
  assert.equal(current.submit.disabled,false);
  current.form.emit('submit');
  assert.equal(await first,true);
  const second=requestExcelConsent();
  assert.equal(current.checkbox.checked,false);
  assert.equal(current.submit.disabled,true);
  current.cancel.emit('click');
  assert.equal(await second,false);
  const third=requestExcelConsent();
  current.close();
  assert.equal(await third,false);
 }finally{
  if(prior===undefined)delete globalThis.document;
  else globalThis.document=prior;
 }
});

test('workspace and saved report download paths all invoke consent',()=>{
 const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const workspace=source('public/civanta-workspace/full-report.js');
 assert.match(workspace,/if \(!\(await requestExcelConsent\(openWorkspaceDialog\)\)\) return false/);
 assert.match(workspace,/if \(options\.termsAccepted !== true\) return false/);
 const profile=source('src/features/civanta/MyPlantsPanel.tsx');
 assert.ok(profile.indexOf('await requestExcelConsent()')<profile.indexOf('setExportId(plant.id)'));
 assert.match(profile,/termsAccepted: true/);
 const bridge=source('public/civanta-workspace/plants.js');
 assert.match(bridge,/event\.data\.termsAccepted !== true/);
 const history=source('src/features/calculation-history/HistoryPanel.tsx');
 assert.ok(history.indexOf('await requestExcelConsent()')<history.indexOf('await exportSavedRun(id)'));
 const consent=source('public/civanta-workspace/excel-consent.mjs');
 assert.match(consent,/href="\/terms"/);
 assert.match(consent,/href="\/privacy"/);
});

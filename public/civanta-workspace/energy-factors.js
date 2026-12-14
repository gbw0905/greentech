// EPA eGRID2023 revision 2, total output CO2e rates in lb/MWh.
const energyGridReference=Object.freeze({AKGD:905.109,AKMS:522.400,AZNM:706.189,CAMX:429.983,ERCT:736.629,FRCC:784.785,HIMS:1133.294,HIOA:1498.947,MROE:1404.963,MROW:926.552,NEWE:543.178,NWPP:635.267,NYCW:865.744,NYLI:1189.333,NYUP:242.776,PRMS:1548.530,RFCE:599.170,RFCM:975.978,RFCW:916.054,RMPA:1042.539,SPNO:867.740,SPSO:875.567,SRMV:741.741,SRMW:1248.582,SRSO:846.007,SRTV:903.306,SRVC:596.326,'U.S.':770.884});
function installEnergyFactorPicker(v,refresh){
 const power=document.querySelector('#inventoryStages [data-key="powerRegion"]')?.closest('.inventory-section');
 if(!power)return;
 const panel=document.createElement('div');panel.className='energy-factor-picker';
 panel.innerHTML='<strong>Published electricity references</strong><p class="small muted">US EPA eGRID 2023 revision 2. Generation-only CO₂e; excludes upstream fuel and transmission losses. Not a complete lifecycle factor.</p><label class="field"><span class="label">US grid region</span><select><option value="">Select reference</option>'+Object.keys(energyGridReference).map(k=>'<option value="'+k+'">'+k+' — '+(energyGridReference[k]*.45359237).toFixed(2)+' g CO₂e/kWh</option>').join('')+'</select></label><button type="button" class="secondary">Apply selected generation factor</button> <a href="https://www.epa.gov/egrid/summary-data" target="_blank" rel="noopener noreferrer">Original EPA data</a><p class="small muted">For other countries and full lifecycle factors, use a documented custom factor. Global AI retrieval is not yet available.</p>';
 const select=panel.querySelector('select'),button=panel.querySelector('button');
 button.disabled=true;select.onchange=()=>button.disabled=!Object.hasOwn(energyGridReference,select.value);
 button.onclick=()=>{const k=select.value;if(!Object.hasOwn(energyGridReference,k))return;v.grid=energyGridReference[k]*.45359237;v.powerRegion='United States / '+k;v.powerSource=k==='U.S.'?2:1;v.powerReference='EPA eGRID2023 revision 2; total output CO2e; generation only, excludes upstream and T&D; https://www.epa.gov/egrid/summary-data';refresh();};
 power.append(panel);
}

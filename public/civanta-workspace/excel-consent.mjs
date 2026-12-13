// Shared by workspace and account exports. No persistent acceptance or prechecked state.
let active = false;
export async function requestExcelConsent(openDialog) {
 if (active) return false;
 active = true;
 const dialog = document.createElement('dialog');
 dialog.id = 'civantaExcelConsent';
 dialog.className = 'civanta-pro-dialog';
 dialog.setAttribute('aria-labelledby','civantaExcelConsentTitle');
 dialog.setAttribute('aria-describedby','civantaExcelConsentDescription');
 dialog.style.cssText = 'width:min(520px,calc(100vw - 32px));box-sizing:border-box;padding:26px;border:1px solid #c5d7e0;border-radius:16px;background:white;color:#102d40;font:inherit;max-height:calc(var(--review-space,100dvh) - 24px);overflow:auto';
 dialog.innerHTML = `
 <style>
 #civantaExcelConsent::backdrop{background:rgba(11,30,32,.55)}
 #civantaExcelConsent a{color:#126f56;text-decoration:underline;text-underline-offset:2px}
 #civantaExcelConsent button{font:inherit;cursor:pointer;border-radius:8px;padding:10px 16px;font-weight:650}
 #civantaExcelConsent button:disabled{opacity:.45;cursor:not-allowed}
 </style>
 <p style="font-size:12px;font-weight:700;color:#126f56;margin:0 0 8px">GLOBAL BIOENERGY WATCH · CIVANTA</p>
 <h2 id="civantaExcelConsentTitle" style="font-size:23px;margin:0 0 10px">Before you download Excel</h2>
 <p id="civantaExcelConsentDescription" style="font-size:14px;line-height:1.6;margin:0 0 16px">Please review our terms and privacy policy. The workbook contains GBW intellectual property and may contain confidential facility data. Use and share it responsibly.</p>
 <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px;margin-bottom:16px">
  <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use ↗</a>
  <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy ↗</a>
 </div>
 <form>
  <label style="display:flex;align-items:flex-start;gap:10px;padding:12px;background:#f1f7f4;border:1px solid #d4e5dc;border-radius:9px;font-size:14px;line-height:1.5">
   <input type="checkbox" required style="width:18px;height:18px;flex:0 0 18px;margin-top:2px;accent-color:#126f56">
   <span>I agree to the Terms and Conditions (Terms of Use) and acknowledge that I have read the Privacy Policy.</span>
  </label>
  <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:20px">
   <button type="button" data-cancel style="border:1px solid #c5d7e0;background:white;color:#102d40">Cancel</button>
   <button type="submit" disabled style="border:1px solid #126f56;background:#126f56;color:white">Agree &amp; Download Excel</button>
  </div>
 </form>`;
 document.body.append(dialog);
 const form = dialog.querySelector('form');
 const checkbox = form.querySelector('input');
 const submit = form.querySelector('button[type="submit"]');
 let accepted = false;
 checkbox.addEventListener('change',()=>{submit.disabled = !checkbox.checked;});
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if (!checkbox.checked) return;
  accepted = true;
  dialog.close('accepted');
 });
 dialog.querySelector('[data-cancel]').addEventListener('click',()=>dialog.close());
 try {
  return await new Promise((resolve,reject)=>{
   dialog.addEventListener('close',()=>resolve(accepted && dialog.returnValue === 'accepted'),{once:true});
   try {
    if (openDialog) openDialog(dialog);
    else dialog.showModal();
   } catch (error) {reject(error);}
  });
 } finally {
  dialog.remove();
  active = false;
 }
}

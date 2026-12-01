import {test,expect} from '@playwright/test';
import {resetServer,fixture,loginAPI,authFetch,cloudSaved} from './account-helpers.mjs';
const key='1:4-6:v1',email='sequential-print@qa.test';
async function printSheet(page){
 const opening=page.waitForEvent('popup');await page.locator('#print-experiment').click();const sheet=await opening;
 await expect(sheet.locator('#print-now')).toBeEnabled();await sheet.emulateMedia({media:'print'});
 const pdf=await sheet.pdf({format:'A4',preferCSSPageSize:true});
 expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBe(1);await sheet.close();
}
for(const degraded of [false,true])test(degraded?'record response unavailable: print works but next day waits for recovery and completion':'printing and completing require no observations, and the next activity stays unlocked after reload',async({page})=>{
 await resetServer(page);await fixture(page);
 const {childId}=await fixture(page,{email,role:'parent',unlockAll:false,unlockThrough:1,children:[{nickname:'QA sequential',ageBand:'4-6'}]});
 await loginAPI(page,email);
 const prefix='/api/children/'+childId;
 const rec=async()=>{const r=await authFetch(page,prefix+'/progress/records/'+encodeURIComponent(key));expect(r.ok()).toBe(true);return (await r.json()).record};
 const isLocked=async()=>{const r=await authFetch(page,prefix+'/curriculum');expect(r.ok()).toBe(true);const {experiments}=await r.json();return experiments[1].locked};
 const fault='**'+prefix+'/progress/records/*';
 if(degraded)await page.route(fault,r=>r.request().method()==='GET'?r.fulfill({status:503,contentType:'application/json',body:'{"ok":false,"error":{"code":"QA_UNAVAILABLE","message":"QA record read unavailable"}}'}):r.continue());
 await page.goto('/#lab');
 await expect(page.locator('#day-number')).toContainText('DAY 01 / 365');await expect(page.locator('#print-experiment')).toBeEnabled();
 expect(await isLocked()).toBe(true);
 const initial=await rec();expect(initial.completed).toBe(false);expect(initial.records).toEqual({});
 await printSheet(page);expect(await isLocked()).toBe(true);
 expect((await rec()).completed).toBe(false);expect((await rec()).records).toEqual({});
 await page.locator('#tab-observations').click();
 if(degraded){
  await expect(page.locator('#complete-day')).toBeDisabled();await expect(page.locator('[data-field]')).toHaveCount(0);
  expect(await isLocked()).toBe(true);await page.unroute(fault);await page.locator('#retry-record').click();await cloudSaved(page);
 }
 await expect(page.locator('[data-field="spoken"]')).toHaveValue('');
 await expect(page.locator('#complete-day')).toBeEnabled();await page.locator('#complete-day').click();await cloudSaved(page);
 expect(await rec()).toMatchObject({completed:true,records:{}});
 await expect.poll(isLocked).toBe(false);
 await page.locator('#day-next').click();
 await expect(page.locator('#day-number')).toContainText('DAY 02 / 365');await expect(page.locator('#print-experiment')).toBeEnabled();await cloudSaved(page);
 await page.reload();await expect(page.locator('#day-number')).toContainText('DAY 02 / 365');await expect(page.locator('#print-experiment')).toBeEnabled();
 expect(await isLocked()).toBe(false);expect(await rec()).toMatchObject({completed:true,records:{}});
});

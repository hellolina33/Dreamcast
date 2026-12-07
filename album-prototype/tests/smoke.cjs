// Smoke test: node tests/smoke.cjs [base-url] [export.zip]
// Needs Playwright. Default base: http://localhost:8080
const {chromium}=require('playwright');
const BASE=process.argv[2]||'http://localhost:8080';const ZIP=process.argv[3];
const ok=(c,m)=>{if(!c)throw new Error('ÉCHEC : '+m);console.log('ok  '+m)};
(async()=>{
 const b=await chromium.launch();let fail=0;
 for(const [w,h,n] of [[1280,900,'ordinateur'],[390,844,'téléphone']]){
  const p=await b.newPage({viewport:{width:w,height:h}});const errs=[];
  p.on('pageerror',e=>errs.push(e.message));
  try{
   await p.goto(BASE+'/#jour-2');await p.waitForTimeout(1500);
   ok(await p.locator('#ttl').innerText()==='Lisbonne & Algarve 2026',n+' : album d\'exemple affiché');
   ok(await p.locator('#jour-2[open]').count()===1,n+' : lien #jour-2 ouvre le jour 2');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' : pas de défilement horizontal');
   await p.locator('#jour-1 .ph').first().click();await p.waitForTimeout(300);
   ok(await p.locator('#lb:not([hidden])').count()===1,n+' : visionneuse ouverte');
   await p.click('[data-rx="❤️"]');await p.fill('#cn','Inès');await p.fill('#ct','Trop beau');await p.click('#cf .send');
   ok((await p.locator('.com li').first().innerText()).includes('Trop beau'),n+' : commentaire publié');
   await p.click('#fav');ok((await p.locator('#fav').innerText()).includes('En couverture'),n+' : mise en couverture');
   await p.keyboard.press('Escape');await p.waitForTimeout(200);
   ok(await p.locator('#lb[hidden]').count()===1,n+' : Échap ferme la visionneuse');
   await p.keyboard.press('Control+K');await p.keyboard.type('coucher');await p.waitForTimeout(200);
   ok(await p.locator('.pi').count()>=2,n+' : recherche trouve « coucher »');
   await p.keyboard.press('Escape');
   await p.click('#tl [data-tab=cast]');await p.waitForTimeout(400);
   ok(await p.locator('.hours i').count()===24,n+' : distribution, activité par heure');
   await p.click('#tl [data-tab=create]');await p.click('summary:has-text("Réglages")');
   await p.fill('#rfrom','2026-07-12');await p.fill('#rto','2026-07-13');await p.click('#rapply');await p.waitForTimeout(300);
   ok(await p.locator('.day').count()===2,n+' : période du voyage appliquée');
   await p.click('#tl [data-tab=create]');await p.click('#rreset');await p.waitForTimeout(300);
   ok(await p.locator('.day').count()===5,n+' : retour à toute la discussion');
   if(ZIP){await p.setInputFiles('#file',ZIP);await p.waitForTimeout(1500);ok(await p.locator('.day').count()>0,n+' : import du zip '+ZIP)}
   ok(!errs.length,n+' : aucune erreur JavaScript '+errs.join(' | '));
  }catch(e){fail++;console.log(e.message)}
  await p.close();
 }
 await b.close();process.exit(fail?1:0);
})();

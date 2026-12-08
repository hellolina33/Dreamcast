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
   await p.goto(BASE+'/');await p.waitForTimeout(1200);
   ok(await p.locator('#landing:not([hidden]) h1.hl').count()===1&&await p.locator('#app[hidden]').count()===1,n+' : page d\'accueil affichée, pas de démo');
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' : accueil sans défilement horizontal');
   await p.locator('#fonctionnalites').scrollIntoViewIfNeeded();await p.click('.ft[data-f="4"]');
   ok(await p.locator('#ftv[data-f="4"]').count()===1,n+' : vitrine des fonctionnalités cliquable');
   await p.click('.qa summary >> nth=2');ok(await p.locator('.qa[open]').count()===1,n+' : FAQ dépliée');
   await p.click('#demo');await p.waitForTimeout(800);
   ok(await p.locator('#ttl').innerText()==='Lisbonne & Algarve 2026',n+' : bouton « album d\'exemple »');
   await p.click('#home');await p.waitForTimeout(300);ok(await p.locator('#landing:not([hidden])').count()===1,n+' : retour à l\'accueil');
   await p.route('**/api/story',r=>r.fulfill({json:{story:{title:'Le grand sud',summary:'P1 et P2 partent au soleil.',days:[{day:1,title:'Départ',story:'P1 rate presque le taxi.'}],moments:{}}}}));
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
   await p.click('#tl [data-tab=album]');await p.click('#aiw');await p.click('#aigo');await p.waitForTimeout(600);
   ok((await p.locator('.story').innerText()).includes('Inès et'),n+' : récit IA affiché, prénoms rétablis');
   ok(await p.locator('#ttl').innerText()==='Le grand sud',n+' : titre proposé par l\'IA');
   await p.evaluate(()=>{window.print=()=>{window.__printed=(window.__printed||0)+1}});await p.click('#printb');await p.waitForTimeout(800);
   ok(await p.locator('#bk').isVisible()&&await p.locator('#bkpages .bp-opener').count()===5,n+' : livre photo mis en page (un début de chapitre par jour)');
   ok((await p.locator('#bkstage .bp-cover h1').innerText())==='Le grand sud',n+' : couverture reprend le titre de l\'album');
   const gi=await p.evaluate(()=>[...document.querySelectorAll('#bkpages .bk-th')].findIndex(b=>b.querySelector('.bp-p2,.bp-p3,.bp-p4')));
   await p.click(`#bkpages [data-bp="${gi}"]`);await p.click('#bkside [data-lay=p1]');
   ok(await p.locator('#bkstage .bp.sel.bp-p1').count()===1,n+' : mise en page de la page changée');
   await p.click('#bkstage .bp.sel figure.sl');const src0=await p.locator('#bkstage .bp.sel figure.sl img').getAttribute('src');
   const alt=await p.evaluate(s=>[...document.querySelectorAll('#bkside [data-tray] img')].find(i=>i.getAttribute('src')!==s)?.closest('button').dataset.tray,src0);
   await p.click(`#bkside [data-tray="${alt}"]`);
   ok(await p.locator('#bkstage .bp.sel figure.sl img').getAttribute('src')!==src0,n+' : photo remplacée depuis le bac');
   await p.locator('#bkstage .bp.sel [data-k=cap0]').fill('Ma légende');await p.locator('#bkstage .bp.sel [data-k=cap0]').press('Enter');await p.waitForTimeout(400);
   ok(await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('book')))).pages.some(x=>x.tx.cap0==='Ma légende')),n+' : légende modifiée et gardée');
   await p.click('#bkpdf');await p.waitForTimeout(800);
   ok(await p.evaluate(()=>window.__printed===1&&document.querySelectorAll('#book .bp').length===document.querySelectorAll('#bkpages .bk-th').length),n+' : PDF du livre préparé, toutes les pages');
   await p.click('#bkx');ok(await p.locator('#bk').isHidden(),n+' : retour à l\'album');
   await p.click('#tl [data-tab=create]');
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

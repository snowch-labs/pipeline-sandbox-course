// The steps page without noise: what is gone, what shows only when it is news,
// the offer after three slow builds, the first-start dialog, the Settings
// stand-in, and the glide to the next step.
// page.cjs says which page it opens.
//   node quiet.cjs [WIDTHS] [SHOTDIR]
const {assert,engine,launch,open,L}=require('./page.cjs');
const widths=(process.argv[2]||'320,390,820').split(',').map(Number),shots=process.argv[3];
const OFFER='Builds are slow on this device. Switch to the faster compiler? It gives fewer warnings.',WARNING='Use trusted code only. Keep secrets out of the guest.';
(async()=>{
 const browser=await launch();
 for(const width of widths){
  const say=m=>width+' px: '+m,t=await open(browser,{width,compiler:'gcc',first:true,at:'steps/'}),{page,until,field,seen}=t;
  const shot=async name=>{if(shots)await t.shot(`${shots}/quiet-${width}-${name}.png`)};
  const box=s=>page.evaluate(s=>{const b=document.querySelector(s).getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(Math.round)+''},s);
  const words=()=>page.evaluate(()=>document.querySelector('#lesson-1').innerText.replace(/\s+/g,' '));
  const shown=s=>page.isVisible(L+s),pause=(ms=450)=>page.waitForTimeout(ms);
  const step=async id=>{await page.locator(L+`[data-step=${id}]>summary`).tap();await pause();};
  // What is gone from the step, and where it went.
  const text=await words();
  for(const gone of ['Run last build','TinyCC','GCC','trusted code','secrets','A guess is optional','Not built yet','Edits are saved','Draft','Line 1'])assert.ok(!text.includes(gone),say('the lesson still says: '+gone));
  assert.equal(await page.evaluate(()=>document.querySelector('#source-and-licences').firstElementChild.textContent),WARNING,say('the warnings start the Source and licences content'));
  assert.equal(await shown('[data-reset]'),false,say('nothing to reset yet'));
  // The cursor's place and the first edit's note come without moving anything.
  const CODE=L+'[data-code]',parts=[CODE,'.lesson-code','.lesson-question','[data-next=run]'].map(s=>s.startsWith('#')?s:L+s);
  const where=async()=>{const y=await page.evaluate(()=>scrollY);return JSON.stringify([y,...await Promise.all(parts.map(box))])};
  await page.evaluate(()=>document.querySelector('[data-code]').scrollIntoView({block:'center'}));await pause(100);
  const before=await where();assert.equal(await shown('[data-position]'),false);
  await page.evaluate(()=>document.querySelector('[data-code]').focus({preventScroll:true}));assert.ok(await shown('[data-position]'),say('the place shows while the editor has the focus'));assert.match(await t.text('[data-position]'),/^Line \d+, column \d+$/);
  assert.equal(await where(),before,say('the place moves nothing'));
  await page.evaluate(()=>{const c=document.querySelector('[data-code]');c.setSelectionRange(0,0)});await page.keyboard.type('/');await pause(100);
  assert.equal(await t.text('[data-storage]'),'Edits are saved in this browser.');assert.equal(await where(),before,say('the note moves nothing'));assert.ok(await shown('[data-reset]'));
  assert.ok(await page.evaluate(()=>{const n=document.querySelector('[data-storage]').getBoundingClientRect(),p=document.querySelector('[data-position]'),b=p.getBoundingClientRect(),c=document.querySelector('.lesson-code').getBoundingClientRect();return n.right<=c.right&&(!p.offsetParent||n.right<=b.left)}),say('the note fits its line'));await shot('first-edit');
  await page.evaluate(()=>document.activeElement.blur());assert.equal(await shown('[data-position]'),false);assert.equal(await where(),before);
  await page.locator(L+'[data-reset]').tap();await pause(100);assert.equal(await shown('[data-reset]'),false);
  await step('run');await step('read');await page.focus(CODE);await page.keyboard.type('x');await pause(100);assert.equal(await t.text('[data-storage]'),'',say('the note shows once'));
  await page.locator(L+'[data-reset]').tap();await page.evaluate(()=>document.activeElement.blur());
  // Settings: the theme, the compiler and this lesson.
  const gear=page.locator('#settings-open'),dialog=page.locator('#settings-stand-in');assert.equal(await gear.getAttribute('aria-haspopup'),'dialog');assert.match(await gear.innerText()||await gear.textContent(),/Settings/);
  await page.evaluate(()=>scrollTo(0,0));await gear.tap();await shot('settings');assert.ok(await dialog.isVisible());assert.match(await dialog.innerText(),/stand-in/i);
  assert.ok(await dialog.getByLabel('GCC',{exact:false}).first().isChecked());
  await dialog.getByLabel('Dark').check();assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),'dark');
  await dialog.getByLabel('Same as this device').check();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),undefined);
  assert.equal(await page.evaluate(()=>{const d=document.querySelector('#settings-stand-in').getBoundingClientRect();return d.left>=0&&d.right<=innerWidth&&d.top>=0&&d.bottom<=innerHeight}),true,say('Settings fits the screen'));
  await page.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.equal(await page.evaluate(()=>document.activeElement.id),'settings-open');
  // The first start: the warnings are in plain sight, on a small phone too.
  await step('run');if(width===320)await page.setViewportSize({width,height:568});
  await page.locator(L+'[data-build]').tap();await page.locator('#code-runner-intro-dialog[open]').waitFor();
  assert.ok(await page.evaluate(w=>{const p=document.querySelector('#runner-intro-safety'),b=p.getBoundingClientRect(),d=p.closest('dialog').getBoundingClientRect();return p.textContent===w&&!p.closest('details')&&b.top>=d.top&&b.bottom<=Math.min(d.bottom,innerHeight)&&b.height>0},WARNING),say('the warnings are in view in the first-start dialog'));
  await shot('first-start');await page.locator('#code-runner-intro-dialog [data-intro-back]').tap();
  if(width===320)await page.setViewportSize({width,height:t.height});
  // Make each build look 9 seconds longer than it is, from the moment that it starts.
  await page.evaluate(()=>{const now=performance.now.bind(performance),status=document.querySelector('[data-status]');let extra=0;performance.now=()=>now()+extra;
   window.said=[];new MutationObserver(()=>{const s=status.textContent;said.push(s);if(/^Compiling/.test(s))extra+=9000}).observe(status,{childList:true,characterData:true,subtree:true});});
  await until(/waiting for you/);
  const end=async()=>{await page.fill(field,'7');await page.press(field,'Enter');await until(/The program ended/);await pause(450);};
  const build=async()=>{await page.locator(L+'[data-build]').tap();await until(/^(?!The program ended)/);await until(/waiting for you/);};
  await end();
  if(width===widths[0]){
   // The first build counts too, unless it had begun before the clock was changed.
   const counted=await page.evaluate(()=>said.filter(s=>/^Compiling/.test(s)).length);
   for(let n=counted+1;n<=3;n++){assert.equal(await shown('.slow-offer'),false,say('no offer before build '+n));await build();assert.equal(await shown('.slow-offer'),false,say('no offer while the program waits'));await end();}
   assert.equal(await page.evaluate(()=>document.querySelector('.slow-offer')?.innerText.replace(/\s+/g,' ')),OFFER+' Switch Not now',say('three slow builds bring the offer'));
   assert.ok(await page.evaluate(()=>{const o=document.querySelector('[data-output]').getBoundingClientRect(),s=document.querySelector('.slow-offer').getBoundingClientRect();return s.top>=o.bottom&&s.top-o.bottom<60}),say('the offer is under Output'));
   assert.ok(!(await words()).includes('Output (TinyCC)'));await shot('offer');
   assert.ok(!(await page.evaluate(()=>said.join())).includes('GCC'),'the status does not name GCC');
   await page.getByRole('button',{name:'Switch',exact:true}).tap();assert.match(await t.text('.slow-offer'),/Your next build uses the faster compiler/);
   assert.equal(await page.evaluate(()=>localStorage.getItem('typed-input-prototype:compiler')),'tinycc');
   await build();assert.match(await words(),/Output \(TinyCC\)/,say('the output names TinyCC'));await end();assert.equal(await shown('.slow-offer'),false);await shot('tinycc');
   await page.reload();await t.ready();assert.match(await t.text('.pilot-output-heading'),/TinyCC/,'an earlier output keeps its name');
   // The same rules without waiting for builds: a quick one starts the count again, and Not now ends it.
   const rules=await page.evaluate(async()=>{const {mountSlowOffer}=await import(new URL('../chapters/slow-offer.mjs',location.href.split(/[?#]/)[0]).href);localStorage.removeItem('typed-input-prototype:compiler');
    const place=document.createElement('div'),home=document.createElement('div');home.append(place);document.body.append(home);const o=mountSlowOffer(place),out=[],go=(...ms)=>{let shown=false;for(const m of ms){o.built({buildMs:m,faster:true});shown=o.quiet()||shown;}return shown;};
    out.push(go(9000,9000,7999,9000,9000),go(9000));home.querySelector('button:last-child').click();out.push(home.textContent,go(9000,9000,9000,9000),go(9000,9000,9000));
    const p=mountSlowOffer(place);localStorage.removeItem('typed-input-prototype:slow-build-offer');for(let i=0;i<4;i++)p.built({buildMs:9000,faster:false});out.push(p.quiet());p.built({});out.push(p.quiet());home.remove();return out;});
   assert.deepEqual(rules,[false,true,'Nothing changed. You can choose the compiler in Settings.',false,false,false,false]);
  }
  // On demand, for whoever judges the page.
  await page.evaluate(()=>scrollTo(0,0));await page.locator('[data-show-offer]').tap();await pause();assert.ok(await shown('.slow-offer'));
  assert.ok(await page.evaluate(()=>{const b=document.querySelector('.slow-offer').getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight+1}),say('the offer that was asked for is in view'));
  await page.getByRole('button',{name:'Not now',exact:true}).tap();
  // Start again, from Settings, before the lesson is finished.
  const asked=seen.dialogs.length;await page.evaluate(()=>scrollTo(0,0));await gear.tap();await dialog.getByRole('button',{name:'Start this lesson again'}).tap();await pause();
  assert.equal(seen.dialogs.length,asked+1,'it asks once');assert.ok(await shown('[data-next=run]'));assert.equal(await shown('.slow-offer'),false);assert.equal(await page.evaluate(()=>localStorage.getItem('typed-input-prototype:pilot:lesson-1-steps')),null);
  assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.failed,[]);await t.ctx.close();
  // The glide ends where a page without motion goes at once, and takes a moment to get there.
  const ends={};
  for(const motion of ['reduce','no-preference']){const g=await open(browser,{width,motion,at:'steps/'}),p=g.page;await p.check(L+'input[value=A]');await p.locator(L+'[data-next=run]').scrollIntoViewIfNeeded();
   ends[motion]=await p.evaluate(async()=>{const top=()=>Math.round(document.querySelector('#step-2').getBoundingClientRect().top),seen=[];document.querySelector('[data-next=run]').click();for(let i=0;i<90;i++){seen.push(top());await new Promise(ok=>requestAnimationFrame(ok));}return {places:new Set(seen).size,end:top(),height:innerHeight};});await g.ctx.close();}
  assert.ok(Math.abs(ends.reduce.end-ends['no-preference'].end)<=2,say('the glide ends in the same place '+JSON.stringify(ends)));assert.equal(ends.reduce.places,1,say('no motion when the device asks for less'));
  if(width<768){assert.ok(ends['no-preference'].places>2,say('it glides'));assert.ok(ends.reduce.end>ends.reduce.height*.3,say('the next title stays in the lower part of the screen '+JSON.stringify(ends)));}
  console.log('PASS',engine,'quiet',width,JSON.stringify(ends));
 }
 await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

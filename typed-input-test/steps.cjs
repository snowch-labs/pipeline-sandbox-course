// The lesson in steps: one step at a time, nothing locked, nothing moves by
// itself, and Back, reload, printing and a page without scripts all work.
// page.cjs says which page it opens.
//   node steps.cjs [WIDTHS] [SHOTDIR]     THEMES=light,dark
// ALL=1 tries each way at every width, not only at 390 and 820.
const {assert,engine,launch,open,L}=require('./page.cjs');
const widths=(process.argv[2]||'320,390,430,820').split(',').map(Number),shots=process.argv[3];
const themes=(process.env.THEMES||'light,dark').split(',');
const KEY='typed-input-prototype:pilot:lesson-1-steps';
(async()=>{
 const browser=await launch();
 for(const theme of themes)for(const width of widths)for(const way of theme==='light'&&(process.env.ALL||width===390||width===820)?['','moves','stays']:['']){
  const where=`${width} px, ${theme}, ${way||'best way'}: `,kept={'typed-input-prototype:pilot:lesson-1':'{"done":true}','c-foundry:pilot:values-2':'{"done":true}'};
  const t=await open(browser,{width,theme,kept,at:'steps/'+(way&&'?code='+way)}),{page,until,seen,field}=t,say=m=>where+m;let n=0;
  const shot=async name=>{if(shots&&(way||width===390||width===820))await t.shot(`${shots}/${way||'best'}-${theme==='dark'?'dark-':''}${width}-${++n}-${name}.png`)};
  const state=()=>page.evaluate(()=>({open:[...document.querySelectorAll('[data-step]')].filter(d=>d.open).map(d=>d.dataset.step),current:document.querySelector('[data-step] [aria-current=step]')?.parentElement.dataset.step,
   focus:document.activeElement.closest('[data-step]')?.dataset.step+' '+document.activeElement.tagName,hash:location.hash,results:[...document.querySelectorAll('[data-step-result]')].map(e=>e.textContent),
   titles:[...document.querySelectorAll('.step-title')].filter(e=>e.offsetParent).length,code:document.querySelector('[data-code]').value,sideways:document.documentElement.scrollWidth>innerWidth}));
  const at=async(id,focus=true)=>{const s=await state();assert.deepEqual(s.open,[id],say(id+' alone is open'));assert.equal(s.current,id);if(focus)assert.equal(s.focus,id+' SUMMARY',say('the focus is on the title of the open step'));
   assert.equal(s.titles,4,say('all the titles show'));assert.equal(s.sideways,false,say('no sideways scroll in '+id));return s;};
  // Playwright brings what it taps into view, as a learner does.
  const tap=async s=>{await page.locator(L+s+':visible').first().tap();await page.waitForTimeout(450);};
  const visible=(...s)=>page.evaluate(s=>s.every(x=>{const [q,from,to]=x.split('@'),e=document.querySelector('#lesson-1 '+q);if(!e.offsetParent)return false;const b=e.getBoundingClientRect(),c=getComputedStyle(e),h=parseFloat(c.lineHeight),p=parseFloat(c.paddingTop);
   const top=from?b.top+p+(from-1)*h:b.top,bottom=to?b.top+p+to*h:b.bottom;return top>=-1&&bottom<=innerHeight+1}),s);
  const first=await at('read',false);assert.deepEqual(first.results,['','','','']);await shot('guess');
  // The question and the lines that it is about are on one screen.
  if(width>=390&&way!=='stays'){await page.evaluate(()=>{const b=document.querySelector('[data-choices]').getBoundingClientRect();if(b.bottom>innerHeight)scrollBy({top:b.bottom-innerHeight+4,behavior:'instant'})});assert.ok(await visible('[data-code]@5@10','.lesson-question','[data-choices]'),say('the question and its lines are on one screen'));}
  // A guess may be skipped, and any row opens.
  assert.equal(await t.text('[data-next=run]'),'Skip the guess, and run it');
  await tap('[data-step=fix]>summary');let s=await at('fix');assert.match(s.code,/Tickets/,say('step 4 brings its own program'));
  await tap('[data-step=why]>summary');s=await at('why');assert.match(s.code,/Number from/,say('step 3 is about the example'));assert.ok(await page.isVisible(L+'[data-step-empty]'),say('step 3 says to run first'));assert.equal(await page.isVisible(L+'[data-explain]'),false);
  // Back goes to the step before, as it does between pages.
  await page.goBack();await page.waitForTimeout(450);await at('fix');await page.goBack();await page.waitForTimeout(450);await at('read');
  await page.check(L+'input[value=A]');assert.equal(await t.text('[data-next=run]'),'Next: run it');
  // Two quick taps are one step.
  await page.locator(L+'[data-next=run]').scrollIntoViewIfNeeded();
  await page.evaluate(()=>{document.querySelector('[data-next=run]').click();document.querySelector('[data-next=why]').click();document.querySelector('[data-step=fix]>summary').click();});await page.waitForTimeout(450);
  s=await at('run');assert.equal(s.results[0],'Your guess: A');assert.equal(s.hash,'#step-2');await shot('run');
  await tap('[data-build]');await until(/waiting for you/);await page.waitForTimeout(250);
  assert.ok(await page.evaluate(()=>document.activeElement.matches('.program-row input')),say('the field has the focus'));
  assert.ok(await visible('.program-row'),say('the field is in view'));
  const height=page.viewportSize().height;await page.setViewportSize({width,height:Math.round(height*(width<600?.5:.6))});await page.waitForTimeout(250);
  assert.ok(await visible('.program-row','.program-waiting'),say('the field and its sentence are in view above a keyboard'));await shot('keyboard');
  await page.setViewportSize({width,height});
  for(const [line,re] of [['11',/please: $/],['abc',/please: abc\n1 to 10, please: $/]]){await page.fill(field,line);await page.press(field,'Enter');await page.waitForFunction(re=>new RegExp(re).test(document.querySelector('[data-output]').textContent),re.source);}
  await page.fill(field,'7');await page.press(field,'Enter');await until(/The program ended/);await page.waitForTimeout(450);
  s=await state();assert.deepEqual(s.open,['run'],say('a step does not close by itself'));assert.equal(s.results[1],'It ended with: You chose 7.');assert.equal(s.results[2],'',say('a closed row does not give the answer away'));await shot('ended');
  await tap('[data-next=why]');s=await at('why');assert.match(await t.text('[data-predict-feedback]'),/You chose A/);assert.ok(await page.isVisible(L+'[data-code]'),say('the code is with the walkthrough'));await shot('what-happened');
  // The learner searches for a word: the browser opens that row. The step in use stays as it is.
  await page.evaluate(()=>{document.querySelector('[data-step=read]').open=true});await page.waitForTimeout(100);assert.deepEqual((await state()).open,['read','why']);
  // Printing shows every step, then the page is as before.
  await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));assert.equal((await state()).open.length,4,say('printing shows every step'));await page.evaluate(()=>dispatchEvent(new Event('afterprint')));assert.deepEqual((await state()).open,['read','why']);
  await tap('[data-next=fix]');s=await at('fix');assert.equal(s.results[2],'The answer was B');assert.match(s.code,/Tickets/);
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY',say('no keyboard opens by itself on the way to the fix'));await shot('fix');
  await tap('[data-check]');await until(/Not fixed yet/,'[data-fix-feedback]');await page.waitForTimeout(300);
  assert.ok(await visible('[data-fix-feedback]>strong'),say('the result is in view'));await at('fix',false);
  assert.ok(await page.evaluate(()=>{const c=document.querySelector('[data-code]'),f=document.querySelector('[data-fix-feedback]');return Boolean(c.offsetParent)&&(Boolean(document.querySelector('.is-pinned'))||f.getBoundingClientRect().bottom<=c.getBoundingClientRect().top)}),say('the hint stands before the code that it is about'));await shot('hint');
  const mine=s.code.replace('        printf("1 to 4','        while (getchar() != \'\\n\') { }\n        printf("1 to 4');
  if(!await page.isVisible(L+'[data-code]'))await tap('[data-show-part=code]');await page.fill(L+'[data-code]',mine);
  // A look back at an earlier step keeps the learner's work.
  await tap('[data-step=why]>summary');assert.match((await at('why')).code,/Number from/);await tap('[data-step=fix]>summary');assert.equal((await at('fix')).code,mine,say('the work on the fix is kept'));
  // A reload returns to the same step.
  await page.reload();await t.ready();s=await at('fix',false);assert.equal(s.code,mine);assert.equal(s.results[1],'It ended with: You chose 7.');
  await tap('[data-check]');await until(/Fixed\./,'[data-fix-feedback]');await page.waitForTimeout(300);assert.ok(await page.isVisible(L+'[data-donebar]'));assert.equal((await state()).results[3],'Fixed');await shot('fixed');
  // Without the address's end, the page opens at the step that was in use.
  await page.goto(page.url().split('#')[0]);await t.ready();await at('fix',false);
  // Nothing that is pinned covers the last control. On a phone the page slides
  // under a pinned top half, as under any header.
  for(const y of [0,400,99999]){await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await page.waitForTimeout(80);
   const covered=await page.evaluate(under=>{const e=document.querySelector('[data-again]'),b=e.getBoundingClientRect();return [.02,.5,.98].filter(k=>{const x=b.left+b.width*k,y=b.top+b.height/2,hit=y>under*innerHeight&&y<innerHeight&&document.elementFromPoint(x,y);return hit&&hit!==e}).length},way==='stays'&&width<768?.52:0);
   assert.equal(covered,0,say('Start this lesson again is not covered at '+y));}
  await page.getByRole('button',{name:'Start this lesson again',exact:true}).tap();await page.waitForTimeout(300);
  s=await at('read',false);assert.deepEqual(s.results,['','','','']);assert.equal(s.code,first.code);assert.equal(await page.isVisible(L+'[data-donebar]'),false);
  const left=await page.evaluate(()=>Object.keys(localStorage).sort());assert.ok(!left.includes(KEY)&&left.includes('typed-input-prototype:pilot:lesson-1')&&left.includes('c-foundry:pilot:values-2'),say('only this lesson is cleared: '+left));
  assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.failed,[]);await t.ctx.close();console.log('PASS',engine,'steps',width,theme,way||'best way');
 }
 // Without scripts everything is there, open and in order.
 const ctx=await browser.b.newContext({viewport:{width:390,height:844},javaScriptEnabled:false}),page=await ctx.newPage();await page.goto('https://snowch-labs.github.io/pipeline-sandbox-course/typed-input/steps/');
 assert.equal(await page.locator('details[data-step][open]').count(),4);for(const s of ['[data-code]','[data-choices]','[data-output]','[data-explain]','[data-fix-goal]','[data-fix-source]'])assert.ok(await page.isVisible(s),'without scripts: '+s);
 assert.equal(await page.isVisible('[data-next]'),false);if(shots)await page.screenshot({path:shots+'/no-scripts-390.png',fullPage:true});
 console.log('PASS',engine,'steps without scripts');await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

// A learner can repeat the lesson: each part by itself, and the whole lesson.
// Nothing else that this site keeps in the browser changes, and Linux runs on.
// page.cjs says which page it opens.
//   node repeat.cjs [WIDTH] [SHOTDIR]
const {assert,engine,launch,open,L,KEY}=require('./page.cjs');
const width=+(process.argv[2]||390),shots=process.argv[3];
const FIX=`#include <stdio.h>

int main(void) {
  int n;
  int c;
  printf("Tickets, 1 to 4: ");
  while (scanf("%d", &n) != 1
         || n < 1 || n > 4) {
    while ((c = getchar()) != '\\n')
      if (c == EOF) return 1;
    printf("1 to 4, please: ");
  }
  printf("Tickets: %d\\n", n);
  return 0;
}
`;
(async()=>{
 const browser=await launch();
 const kept={'c-foundry:pilot:values-2':'{"done":true}','typed-input-prototype:pilot:another-lesson':'{"done":true}','typed-input-prototype:runtime:saved-linux':'kept'};
 const t=await open(browser,{width,kept}),{page,seen,until,field}=t;
 const store=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 const again=page.getByRole('button',{name:'Start this lesson again',exact:true}),guess=page.getByRole('button',{name:'Answer the question again',exact:true});
 // What the learner can see and what is in the form, for comparing with the first visit.
 const state=()=>page.evaluate(()=>{const a=document.querySelector('#lesson-1');return {text:[...a.querySelectorAll('[data-announce]')].reduce((t,e)=>t.replace(e.innerText,''),a.innerText).trim().replace(/\s+/g,' '),code:a.querySelector('[data-code]').value,
  checked:[...a.querySelectorAll('input[type=radio]')].map(x=>x.checked),open:[...a.querySelectorAll('details')].map(d=>d.open),run:a.querySelector('[data-run]').disabled,keys:a.querySelector('.program-row input').inputMode,typed:a.querySelector('.program-row input').value}});
 const fresh=await state(),freshStore=await store();
 assert.doesNotMatch(fresh.text,/wider than the screen/,'the words in the empty output wrap');
 assert.equal(await again.isVisible(),false,'nothing to start again on a first visit');assert.equal(await guess.isVisible(),false);
 const build=async()=>{await page.tap(L+'[data-build]');await until(/waiting for you/);};
 const play=async()=>{await build();await page.fill(field,'7');await page.press(field,'Enter');await until(/The program ended/);};
 await page.check(L+'input[value=A]');await play();
 assert.match(await t.text('[data-predict-feedback]'),/You chose A/);
 const linux=await page.evaluate(()=>{const f=document.querySelector('iframe');if(f)f.dataset.sameLinux='yes';return Boolean(f)});
 // The question again: a clean question, and the answer hidden until the next run.
 await page.tap(L+'[data-run]');await until(/waiting for you/);await guess.tap();
 assert.equal(await page.isVisible('.program-input'),false,'answering again ends the program that waits');
 assert.equal(await page.isVisible(L+'[data-predict-feedback]'),false);assert.equal(await page.isVisible(L+'[data-explain]'),false);assert.equal(await page.isVisible(L+'[data-fix]'),false);
 assert.equal(await page.locator(L+'input[type=radio]:checked').count(),0);assert.ok(await page.evaluate(()=>document.activeElement.type==='radio'),'the focus goes to the choices');
 assert.doesNotMatch(await t.text('[data-output]'),/Number from/);
 await page.check(L+'input[value=B]');await play();assert.match(await t.text('[data-predict-feedback]'),/You chose B. That is right/);
 // The fix, checked, wrong, right, and the faulty program loaded once more.
 await page.tap(L+'[data-fix-load]');const faulty=await page.inputValue(L+'[data-code]');
 const check=async re=>{await page.tap(L+'[data-check]');await until(re,'[data-fix-feedback]');await page.waitForFunction(()=>document.querySelector('[data-build]').getAttribute('aria-disabled')==='false');};
 await check(/Not fixed yet/);await page.fill(L+'[data-code]',FIX);await check(/Fixed\./);
 assert.ok(await page.isVisible(L+'[data-done-bar], '+L+'.lesson-done'));
 await check(/Fixed\./);
 await page.tap(L+'[data-fix-load]');assert.equal(await page.inputValue(L+'[data-code]'),faulty,'the faulty program loads again after a pass');
 assert.equal(await page.isVisible(L+'[data-fix-feedback]'),false);await check(/Not fixed yet/);
 await page.fill(L+'[data-code]',FIX);await check(/Fixed\./);
 // The question again from the fix step: the work on the faulty program and the done mark stay.
 assert.equal(await guess.isVisible(),false,'the question is closed to its summary during the fix');await page.tap(L+'[data-predict]>summary');
 await guess.tap();assert.equal(JSON.parse((await store())[KEY]).done,true);assert.equal(JSON.parse((await store())[KEY]).fix,FIX);
 assert.equal(await page.inputValue(L+'[data-code]'),fresh.code);
 await page.check(L+'input[value=C]');await play();await build();
 // A finished lesson, after a reload, still offers a fresh start.
 await page.tap(L+'[data-stop]');await until(/You stopped the program/);await page.fill(L+'[data-code]',fresh.code+'// mine\n');
 await page.reload();await t.ready();assert.ok(await again.isVisible());assert.notDeepEqual(await state(),fresh);
 if(shots){await again.scrollIntoViewIfNeeded();await t.shot(`${shots}/after-start-again-${width}.png`);}
 // It is the last control of the lesson, low-key, and large enough.
 const last=await page.evaluate(()=>{const n=[...document.querySelectorAll('#lesson-1 button')].filter(b=>b.offsetParent),b=n.at(-1);return {text:b.textContent,h:b.getBoundingClientRect().height,plain:getComputedStyle(b).backgroundColor}});
 assert.deepEqual(last,{text:'Start this lesson again',h:last.h,plain:'rgba(0, 0, 0, 0)'});assert.ok(last.h>=48);
 // No in the confirmation changes nothing.
 const before=await store(),asked=seen.dialogs.length;seen.answer=false;await again.tap();
 assert.deepEqual(await store(),before);assert.equal(seen.dialogs.length,asked+1);
 // Yes: as on a first visit, and only this lesson's record is gone.
 await build();await page.evaluate(()=>{const f=document.querySelector('iframe');if(f)f.dataset.sameLinux='yes'});
 seen.answer=true;await again.tap();assert.equal(seen.dialogs.length,asked+2,'one confirmation');assert.match(seen.dialogs.at(-1),/clears your guess, your code and your results for this lesson/);
 await page.waitForTimeout(200);
 assert.deepEqual(await state(),fresh,'the page is as on a first visit');
 const {[KEY]:mine,...others}=before;assert.ok(mine);assert.deepEqual(await store(),others,'other pages keep their work');assert.deepEqual(await store(),freshStore);
 const at=await page.evaluate(()=>{const e=document.activeElement;return {tag:e.tagName,top:e.getBoundingClientRect().top,height:innerHeight}});
 assert.ok(/^H[12]$/.test(at.tag)&&at.top>=-1&&at.top<at.height/2,'the focus is at the start of the lesson: '+JSON.stringify(at));
 if(linux)assert.equal(await page.evaluate(()=>document.querySelector('iframe')?.dataset.sameLinux),'yes','the same Linux runs on');
 const s=Date.now();await page.check(L+'input[value=B]');await play();const ms=Date.now()-s;
 assert.match(await t.text('[data-predict-feedback]'),/You chose B/);
 // A reload after a fresh start stays fresh.
 await again.tap();await page.reload();await t.ready();assert.deepEqual(await state(),fresh);
 assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.failed,[]);
 console.log('PASS',engine,'repeat',width,'Linux in a frame:',linux,'first build and run after a fresh start:',ms,'ms');await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

// The layout of the typing area: room for the output, clear space, one row for
// the field and Enter, Stop with the program controls, and everything in view
// above a phone's keyboard. page.cjs says which page it opens.
//   node layout.cjs [WIDTHS] [SHOTDIR] [PREFIX]     THEMES=light,dark
const {assert,engine,launch,open,L}=require('./page.cjs');
const widths=(process.argv[2]||'320,390,430,820').split(',').map(Number),shots=process.argv[3],prefix=process.argv[4]||'after';
const themes=(process.env.THEMES||'light,dark').split(',');
// Everything the checks need, measured in one go.
const measure=page=>page.evaluate(()=>{
 const q=s=>document.querySelector('#lesson-1 '+s),r=e=>{if(!e||!e.offsetParent)return null;const b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height}};
 const form=q('.program-input'),out=q('[data-output]'),field=q('.program-row input'),enter=q('.program-enter'),keys=q('[data-keys]'),stop=q('[data-stop]'),words=q('.program-waiting');
 const lum=c=>{const [a,b,d]=c.match(/[\d.]+/g).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a+.7152*b+.0722*d};
 const back=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\)$|transparent/.test(c))return c}return 'rgb(255, 255, 255)'};
 const contrast=e=>{if(!e)return 0;const a=lum(getComputedStyle(e).color),b=lum(back(e));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 // One line of text gives one height of client rectangle.
 const lines=e=>new Set([...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()).flatMap(n=>{const g=document.createRange();g.selectNodeContents(n);return [...g.getClientRects()].map(b=>Math.round(b.top/6))})).size;
 // The lines a sentence takes, and the words on its last line.
 const ending=e=>{const t=e.firstChild,tops=[...t.data.matchAll(/\S+/g)].map(m=>{const g=document.createRange();g.setStart(t,m.index);g.setEnd(t,m.index+m[0].length);return Math.round(g.getBoundingClientRect().top)});return {lines:new Set(tops).size,words:tops.filter(y=>y===tops.at(-1)).length}};
 const inner=form&&getComputedStyle(form);
 const range=document.createRange();range.selectNodeContents(out);const text=[...range.getClientRects()].filter(b=>b.width);
 return {form:r(form),out:r(out),field:r(field),enter:r(enter),keys:r(keys),stop:r(stop),words:r(words),label:r(q('.program-input label')),
  wordsText:words?.textContent,wordsLast:words?ending(words):null,wordsSize:words?parseFloat(getComputedStyle(words).fontSize):0,statusSize:parseFloat(getComputedStyle(q('[data-status]')).fontSize),
  padding:form?Math.min(parseFloat(inner.paddingTop),parseFloat(inner.paddingLeft)):0,lastLine:text.at(-1)?.bottom,
  row:field?[...field.parentElement.children].filter(e=>e.offsetParent).length:0,stopIn:Boolean(stop?.closest('.controls')),
  buttons:[...document.querySelectorAll('#lesson-1 .lesson-run .controls button,#lesson-1 .program-input button')].filter(b=>b.offsetParent).map(b=>[b.textContent.replace(/ for this lesson/,''),lines(b),b.getBoundingClientRect().height,b.getBoundingClientRect().width]),
  contrast:{waiting:contrast(words),switch:contrast(keys),enter:contrast(enter),typed:contrast(q('.program-typed'))||null,output:contrast(out),stop:contrast(stop)},
  scrolled:out.scrollHeight-out.clientHeight-out.scrollTop,scrolls:out.scrollHeight>out.clientHeight+1,lineHeight:parseFloat(getComputedStyle(out).lineHeight),
  fieldBack:getComputedStyle(field??out).backgroundColor,rem:parseFloat(getComputedStyle(document.documentElement).fontSize),sideways:document.documentElement.scrollWidth>innerWidth,height:innerHeight,focus:document.activeElement===field};
});
(async()=>{
 const browser=await launch();
 for(const theme of themes)for(const width of widths){
  const t=await open(browser,{width,theme}),{page,seen,height,field,until}=t,where=`${width} px, ${theme}: `;
  const say=m=>where+m;const shot=async(name,sel)=>{if(shots&&theme==='light')await t.shot(`${shots}/${prefix}-${name}-${width}.png`,sel);else if(shots)await t.shot(`${shots}/${prefix}-${name}-dark-${width}.png`,sel)};
  assert.equal(await page.isVisible(L+'[data-stop]'),false,say('no Stop program before a program runs'));
  assert.equal(await page.isVisible(L+'[data-run]'),true);
  const answer=async(line,count)=>{await page.fill(field,line);await page.press(field,'Enter');
   await page.waitForFunction(([s,n])=>document.querySelector(s).textContent.match(/please: /g)?.length===n,[L+'[data-output]',count],{timeout:20000});await page.waitForFunction(()=>document.querySelector('#lesson-1 .program-input').classList.contains('is-waiting'));};
  await page.tap(L+'[data-build]');await until(/waiting for you/);await page.waitForTimeout(250);
  const common=async(name)=>{const m=await measure(page);
   assert.equal(m.sideways,false,say(name+' has no sideways scroll'));
   assert.ok(m.out.height>=m.lineHeight*5,say(name+': the output has room for at least five lines, not '+(m.out.height/m.lineHeight).toFixed(1)));
   assert.ok(m.form.top-m.out.bottom>=12,say(name+': clear space under the output, not '+(m.form.top-m.out.bottom)));
   assert.ok(m.padding>=14,say(name+': padding inside the typing area, not '+m.padding));
   assert.equal(m.row,2,say('the field and Enter are alone in their row'));
   assert.ok(Math.abs(m.field.top-m.enter.top)<1&&Math.abs(m.field.height-m.enter.height)<1,say('the field and Enter line up'));
   assert.ok(m.enter.left-m.field.right>=8&&m.keys.top-m.enter.bottom>=8,say('gaps between the controls'));
   assert.ok(m.field.width>=130,say('the field is wide enough to type in, not '+m.field.width));
   assert.ok(m.keys.top>=m.field.bottom,say('the switch is under the field'));
   assert.ok(m.stopIn&&m.stop&&m.stop.bottom<m.out.top,say('Stop program stands with the program controls, above the output'));
   for(const [text,lines,h,w] of m.buttons){assert.equal(lines,1,say(`"${text}" stays on one line`));assert.ok(h>=44&&w>=44,say(`"${text}" is ${w} by ${h} px`));}
   for(const k of ['field','enter','keys'])assert.ok(m[k].height>=48,say(k+' is at least 48 px tall'));
   assert.ok(m.wordsSize>m.statusSize,say('the waiting sentence is larger than ordinary text'));
   assert.ok(m.words.bottom<=m.field.top&&m.field.top-m.words.bottom<60&&m.words.top>=m.form.top,say('the waiting sentence stands above the field, in its block'));
   // How many lines it takes depends on the font. No word may stand alone on the last one.
   assert.ok(m.wordsLast.lines<=2&&m.wordsLast.words>=2,say('the waiting sentence wraps well: '+JSON.stringify(m.wordsLast)));
   assert.match(m.wordsText,/waiting for you/);assert.ok(m.focus,say('the field has the focus'));
   for(const k in m.contrast)if(m.contrast[k]!==null)assert.ok(m.contrast[k]>=4.5,say(`contrast of ${k} is ${m.contrast[k].toFixed(2)}`));
   return m;};
  const first=await common('the first question');
  // A screen reader gets the sentence and the question once, politely. On screen the sentence is there once.
  const heard=await page.evaluate(()=>{const s=document.querySelector('#lesson-1 [data-status]');return {role:s.getAttribute('role'),visible:[...s.childNodes].filter(n=>n.nodeType===3||!n.classList.contains('visually-hidden')).map(n=>n.textContent).join(''),live:document.querySelectorAll('#lesson-1 .program-input [aria-live],#lesson-1 .program-input [role=status],#lesson-1 .program-input [role=alert]').length}});
  assert.deepEqual(heard,{role:'status',visible:'',live:0},say('the waiting sentence is announced once and shown once'));
  assert.equal(await t.text('[data-status]'),'The program is waiting for you. It says: Number from 1 to 10:');
  // The switch: a name, a state, and the keyboard. A number question starts with the number keys.
  const sw=page.getByRole('switch',{name:'Letters keyboard',exact:true});
  assert.equal(await page.getAttribute(field,'inputmode'),'numeric');assert.equal(await sw.getAttribute('aria-checked'),'false');
  if(theme==='light')await shot('question');
  await answer('11',1);
  if(engine!=='webkit'){await page.press(field,'Tab');await page.keyboard.press('Tab');assert.ok(await sw.evaluate(e=>e===document.activeElement),say('Tab reaches the switch'));await page.keyboard.press('Space');}
  else await sw.tap();
  assert.equal(await sw.getAttribute('aria-checked'),'true');assert.equal(await page.getAttribute(field,'inputmode'),'text');
  await answer('abc',2);
  assert.equal(await page.getAttribute(field,'inputmode'),'text',say('the learner’s own choice of keyboard stays'));
  assert.equal(await page.locator(L+'.program-typed').allTextContents().then(a=>a.join('|')),'11\n|abc\n');
  const typed=await page.$eval(L+'.program-typed',e=>{const a=getComputedStyle(e),b=getComputedStyle(e.parentElement);return a.textDecorationLine.includes('underline')&&+a.fontWeight>+b.fontWeight&&a.color!==b.color});
  assert.ok(typed,say('typed answers look different from the output, not by colour alone'));
  const later=await common('a later question');
  assert.ok(Math.abs(later.out.height-first.out.height)<1,say('the typing area does not jump in the first turns'));
  await shot('asked-again');
  // The space above a phone's keyboard, which covers about 40 to 50 percent of the screen.
  const space=async(name,part)=>{await page.setViewportSize({width,height:Math.round(height*part)});await page.waitForTimeout(250);const m=await measure(page);
   assert.ok(m.enter.bottom<=m.height&&m.field.top>=0,say(`${name}, ${part*100}% of the height: the field and Enter are in view`));
   assert.ok(m.words.top>=0,say(`${name}, ${part*100}%: the waiting sentence is in view`));
   assert.ok(m.scrolled<=2,say(`${name}, ${part*100}%: a long output still shows its end, not ${m.scrolled} px above it`));
   assert.ok(m.lastLine-m.lineHeight>=0&&m.out.bottom<=m.height,say(`${name}, ${part*100}%: the last line of output is in view: ${JSON.stringify(m)}`));
   if(shots&&part===.5&&width!==820)await shot(name);
   await page.setViewportSize({width,height});await page.waitForTimeout(150);};
  await space('keyboard-space',.6);await space('keyboard-space',.5);
  // A long transcript grows to a limit, then scrolls inside, with its last line in view.
  for(let i=3;i<=16;i++)await answer(String(i*10),i);
  const long=await common('a long transcript');
  assert.ok(long.out.height>first.out.height+40,say('the output grows with its content'));
  assert.ok(long.scrolls&&long.out.height<=Math.min(22*long.rem,height*.6)+2,say('and stops growing: '+long.out.height));
  assert.ok(long.scrolled<=2,say('the last line stays in view inside the output'));
  if(theme==='light')await shot('long');
  await space('long-keyboard-space',.6);await space('long-keyboard-space',.5);
  // Stop: beside Run last build, and gone when the program is.
  await page.tap(L+'[data-stop]');await until(/You stopped the program/);
  assert.equal(await page.isVisible(L+'[data-stop]'),false,say('no Stop program after the program ended'));assert.equal(await page.isVisible('.program-input'),false);
  // A phone's number keyboard comes back only for a new page or a fresh start.
  assert.deepEqual(seen.errors,[]);assert.deepEqual(seen.failed,[]);
  await t.ctx.close();console.log('PASS',engine,'layout',width,theme);
 }
 await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

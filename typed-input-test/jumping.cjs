// How much must a learner move the page to finish the lesson? The same tasks,
// in the same order, on the long page and on each way of the steps page.
// page.cjs says which page it opens.
//   node jumping.cjs [WIDTHS] [WAYS]     prints one JSON line for each
// CHECK=1 fails when the steps lose what they are for.
//
// The learner scrolls only when a thing they need is not in view, and only as
// far as it takes. One gesture moves the page by 60% of what is visible. "Need"
// is: the program, the question, the lines that a text speaks of, the button to
// tap, the output with the field, the result of a check. A phone's keyboard
// takes half of the screen while the program waits or the code is edited, and
// 40% on a tablet. The first screen starts at the lesson's title, so the
// prototype's own notes do not count.
const {assert,launch,open,L}=require('./page.cjs');
const widths=(process.argv[2]||'390,820').split(',').map(Number),ways=(process.argv[3]||'page,moves,stays').split(',');
const FIXED=`#include <stdio.h>

int main(void) {
    int n = 0;
    printf("Tickets, 1 to 4: ");
    while (scanf("%d", &n) != 1
           || n < 1 || n > 4) {
        while (getchar() != '\\n') {
        }
        printf("1 to 4, please: ");
    }
    printf("Tickets: %d\\n", n);
    return 0;
}
`;
(async()=>{
 const browser=await launch(),rows=[];
 for(const width of widths)for(const way of ways){
  const at=way==='page'?'':'steps/?code='+way,size=width>=1200?800:undefined,t=await open(browser,{width,at,size}),{page,until,height}=t;
  await page.evaluate(()=>document.querySelector('#lesson-1 h2').scrollIntoView({block:'start'}));
  const sum={width,way,distance:0,gestures:0,back:0,page:0,taps:0},log=[];
  await page.evaluate(()=>{window.mine=0;window.known=scrollY;window.moved=0;
   // LOG=1 also says which call moved the page.
   window.calls=[];for(const [on,f] of [[window,'scrollBy'],[window,'scrollTo'],[Element.prototype,'scrollIntoView'],[HTMLElement.prototype,'focus']]){const old=on[f];on[f]=function(...a){const y=scrollY,r=old.apply(this,a);if(!window.quiet&&Math.abs(scrollY-y)>1)window.calls.push(f+' '+(this.id||this.className||this.tagName||'')+' '+Math.round(scrollY-y)+' at '+(new Error().stack.split('\n').slice(1,4).map(l=>l.replace(/^.*\/(\w[\w.-]*):(\d+):\d+.*$/,'$1:$2').trim()).join('<')));return r;}}
   let y=scrollY;addEventListener('scroll',()=>{if(Math.abs(scrollY-y)>1)window.calls.push('scroll '+Math.round(y)+'>'+Math.round(scrollY)+' in '+innerHeight+'/'+document.documentElement.scrollHeight);y=scrollY;});});
  // Bring things into view as a learner does. Returns the scrolling that it took.
  const need=async(name,...what)=>{if(process.env.LOG){const by=await page.evaluate(()=>[Math.round(scrollY-window.known),window.calls?.splice(0).join(' ; ')||'']);if(Math.abs(by[0])>1)log.push(['   the page itself, before: '+name,...by]);}
   const got=await page.evaluate(what=>{
    window.quiet=true;const q=s=>document.querySelector('#lesson-1 '+s);let distance=0,gestures=0,back=0;const bench=q('[data-bench]');
    window.moved+=Math.abs(scrollY-window.known);
    const rect=w=>{const [s,from,to]=w.split('@'),e=q(s),b=e.getBoundingClientRect();if(!e.offsetParent)throw Error(w+' is not shown');
     if(!from)return {top:b.top,bottom:b.bottom,e};const c=getComputedStyle(e),h=parseFloat(c.lineHeight),p=parseFloat(c.paddingTop);return {top:b.top+p+(from-1)*h,bottom:b.top+p+to*h,e}};
    const all=()=>{const r=what.map(rect);return {top:Math.min(...r.map(x=>x.top)),bottom:Math.max(...r.map(x=>x.bottom)),e:r[0].e}};
    const go=(target,d)=>{if(Math.abs(d)<=1)return;const before=target===window?scrollY:target.scrollTop;target.scrollBy({top:d,behavior:'instant'});const real=(target===window?scrollY:target.scrollTop)-before;
     const view=target===window?innerHeight:target.clientHeight;distance+=Math.abs(real);if(Math.abs(real)>1){gestures+=Math.ceil(Math.abs(real)/(view*.6)-.001);if(real<-40)back++;}};
    const box=bench&&bench.contains(all().e)&&bench.scrollHeight>bench.clientHeight+1&&/auto|scroll/.test(getComputedStyle(bench).overflowY)?bench:null;
    const show=(target,top,bottom)=>{let r=all();if(r.top>=top-1&&r.bottom<=bottom+1)return;
     if(r.bottom-r.top<=bottom-top)go(target,r.top<top?r.top-top:r.bottom-bottom);
     // Taller than the screen: read it from its top to its end.
     else{if(r.top<top||r.top>top+40)go(target,r.top-top);r=all();if(r.bottom>bottom+1)go(target,r.bottom-bottom);}};
    if(box){const b=box.getBoundingClientRect(),r=all();if(r.top>=Math.max(0,b.top)-1&&r.bottom<=Math.min(innerHeight,b.bottom)+1){window.known=scrollY;window.quiet=false;return {distance,gestures,back};}
     if(b.top<0||b.bottom>innerHeight)go(window,b.top<0?b.top:Math.min(b.bottom-innerHeight,b.top));const c=box.getBoundingClientRect();show(box,Math.max(0,c.top),Math.min(innerHeight,c.bottom));}
    else{const pinned=bench&&bench.offsetParent&&!bench.contains(all().e)&&getComputedStyle(bench).position==='sticky'&&bench.getBoundingClientRect().width>innerWidth*.7;
     show(window,pinned?bench.getBoundingClientRect().height:0,innerHeight);}
    window.known=scrollY;window.quiet=false;return {distance,gestures,back};},what);
   for(const k in got)sum[k]+=got[k];if(got.distance>1)log.push([name,Math.round(got.distance),got.gestures,got.back?'back':'']);};
  const tap=async(name,s)=>{await need(name,s);await page.evaluate(s=>document.querySelector('#lesson-1 '+s).click(),s);sum.taps++;await page.waitForTimeout(420);};
  // How far the title of the next step moves on the screen when the learner taps Next.
  const next=async id=>{const top=()=>page.evaluate(id=>document.querySelector(`#lesson-1 [data-step=${id}]`).getBoundingClientRect().top,id);await need('next',`[data-next=${id}]`);const a=await top();await tap('next',`[data-next=${id}]`);const by=Math.round(await top()-a);(sum.titles??=[]).push(by);
   // Rows above close on this tap, so the scroll position says nothing about what moves on the screen. The title does.
   await page.evaluate(by=>{window.moved+=Math.abs(by);window.known=scrollY},by);};
  const keyboard=async up=>{await page.setViewportSize({width,height:up&&width<1200?Math.round(height*(width<600?.5:.6)):height});await page.waitForTimeout(150);};
  const tab=async part=>{if(await page.locator(L+`[data-show-part=${part}]`).isVisible().catch(()=>false)&&await page.getAttribute(L+`[data-show-part=${part}]`,'aria-pressed')!=='true')await tap('show '+part,`[data-show-part=${part}]`);};
  const CODE='[data-code]',long=way==='page';
  await tab('code');await need('read the program',CODE+'@1@14');
  await need('the question','.lesson-question','[data-choices]');await need('the lines that it is about',CODE+'@5@10');await need('the choices again','.lesson-question','[data-choices]');
  await tap('choose','input[value=A]');if(!long)await next('run');
  await tap('build and run','[data-build]');await until(/waiting for you/);await page.focus(t.field);await keyboard(true);
  const last=async()=>page.evaluate(()=>{const o=document.querySelector('#lesson-1 [data-output]');o.dataset.x='';});await last();
  for(const v of ['11','abc','7']){await need('the output and the field','.program-row');await page.fill(t.field,v);await page.press(t.field,'Enter');await page.waitForTimeout(900);}
  await until(/The program ended/);await keyboard(false);await page.waitForTimeout(420);await need('the output','[data-output]');
  if(!long)await next('why');
  await need('was my guess right','[data-predict-feedback]');await tab('code');await need('the lines that it is about',CODE+'@6@10');
  await need('the walkthrough','[data-explain]');await need('line 8 of the program',CODE+'@8@10');await need('the takeaway','[data-explain] .pilot-takeaway');
  if(long)await tap('the faulty program','[data-fix-load]');else await next('fix');
  await need('what to do',long?'.lesson-goal':'[data-fix-goal]');await tab('code');await need('read the faulty program',CODE+'@1@12');
  await tap('check','[data-check]');await until(/Not fixed yet/,'[data-fix-feedback]');await page.waitForTimeout(300);
  await need('the hint','[data-fix-feedback]>strong','[data-fix-feedback]>p:nth-of-type(1)','[data-fix-feedback]>p:nth-of-type(2)');
  await tab('code');await need('the loop in the program',CODE+'@6@9');
  await page.evaluate(()=>document.querySelector('#lesson-1 [data-code]').focus({preventScroll:true}));await keyboard(true);await need('edit the program',CODE+'@6@9');
  await page.evaluate(v=>{const e=document.querySelector('#lesson-1 [data-code]');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},FIXED);await page.waitForTimeout(100);
  await page.evaluate(()=>document.activeElement.blur());await keyboard(false);
  await tap('check','[data-check]');await until(/Fixed\./,'[data-fix-feedback]');await page.waitForTimeout(300);
  await need('the result','[data-fix-feedback]>strong');await need('the end','[data-donebar]');
  sum.page=Math.round(await page.evaluate(()=>window.moved));
  // The part that no tap on Next asked for. The long page has no Next, so only this part can be compared with it.
  sum.unasked=sum.page-(sum.titles||[]).reduce((n,by)=>n+Math.abs(by),0);sum.distance=Math.round(sum.distance);assert.deepEqual(t.seen.errors,[]);
  rows.push(sum);console.log(JSON.stringify(sum));if(process.env.LOG)for(const l of log)console.log('   ',l.join(' | '));await t.ctx.close();
 }
 if(process.env.CHECK)for(const width of widths){const by=Object.fromEntries(rows.filter(r=>r.width===width).map(r=>[r.way,r])),best=width<768?by.moves:by.stays;
  assert.ok(best.gestures*2<=by.page.gestures&&best.distance*2<=by.page.distance,`${width} px: half the scrolling of the long page, or less`);
  assert.equal(best.back,0,`${width} px: no scrolling back up`);assert.ok(best.unasked<by.page.unasked,`${width} px: the page moves less without a tap on Next: ${best.unasked} and ${by.page.unasked}`);
  // On a tablet that is the move to the question and back. WebKit once added a jump of 472 px when the keyboard closed.
  if(width===820)assert.ok(best.unasked<600,`${width} px: no jump when the keyboard closes: ${best.unasked}`);
  // On a phone, Next moves the next title no more than half of the screen, and to the fix no more than the screen less its title.
  if(width<768){const [run,why,fix]=best.titles.map(Math.abs),screen={320:640,390:844,430:932}[width];assert.ok(Math.max(run,why)<screen/2&&fix<screen*.9,`${width} px: the next title stays near the tap: ${best.titles}`);}console.log('PASS less jumping',width);}
 await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

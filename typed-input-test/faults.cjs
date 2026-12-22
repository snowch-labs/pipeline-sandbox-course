// What a learner sees when a runtime file fails or stalls. Local only: it needs
// SITE and RUNTIME (page.cjs), because the faults are made by the test's server.
//   node faults.cjs fail|stall|slow [SECONDS]
// fail: one disk file answers 503 after Linux has started. stall: it never
// answers. slow: the fast start is not available, so Linux boots normally.
const {assert,launch,open,L}=require('./page.cjs');
const [kind='fail',seconds='45']=process.argv.slice(2);
(async()=>{
 const browser=await launch(),{own}=browser,t=await open(browser,{width:390,compiler:'gcc',at:process.env.AT||''}),{page}=t;
 const status=()=>t.text('[data-status]'),log=[];let at=0,hit=null;
 if(kind==='slow')own.fault=p=>{if(/prepared\./.test(p)){hit=p;return 'fail';}};
 await page.locator(L+'[data-build]').evaluate(b=>b.click());at=Date.now();
 let last='',armed=false;
 for(;;){
  const now=await status(),s=((Date.now()-at)/1000).toFixed(1);
  if(now!==last){console.log(s+' s  '+now);last=now;}
  if(kind!=='slow'&&!armed&&/^Compiling/.test(now)){armed=true;own.fault=p=>{if(/\/(base|c-dev)\/\d+\.bin$/.test(p)&&!hit){hit=p;console.log('    '+kind+': '+p);return kind;}};}
  if(/waiting for you|Linux stopped|could not/.test(now)||s>+seconds)break;
  await page.waitForTimeout(200);
 }
 console.log(JSON.stringify({kind,hit,files:own.seen.filter(p=>/runtime-linux/.test(p)).length,blocks:own.seen.filter(p=>/\d+\.bin$/.test(p)).length,end:last,errors:t.seen.errors.slice(0,3)}));
 await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});

// Drives the prototype page in typed-input/ in a real browser, as a learner would.
// Usage: node typed-input-test/drive.cjs [gcc|tinycc] [320|390|820] [SCREENSHOT_DIR]
//   BROWSER=chromium|firefox|webkit. ALL=1 tries every wrong attempt and fix.
//   FIRST=1 keeps the introduction of a first visit.
// By default it opens the live page. With SITE (the staged site) and RUNTIME (a
// folder that holds runtime-linux/VERSION/ as published), Chromium gets both
// from this machine under the live addresses, and nothing from the network.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const https=require('node:https'),http=require('node:http'),net=require('node:net'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const playwright=require('playwright');
const engine=process.env.BROWSER||'chromium',first=Boolean(process.env.FIRST);
const HOST='snowch-labs.github.io',BASE='/pipeline-sandbox-course/',URL_='https://'+HOST+BASE+'typed-input/';
const [comp='tinycc',width='390',shots]=process.argv.slice(2);const W=+width,H={320:640,390:844,820:1180}[W];
const OUT=(shots||'.')+'/',L='#lesson-1 ';
const TYPES={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.txt':'text/plain'};

async function local(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'typed-input-')),key=dir+'/key.pem',cert=dir+'/cert.pem';
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,'-keyout',key,'-out',cert],{stdio:'ignore'});
 const tls={key:fs.readFileSync(key),cert:fs.readFileSync(cert)};fs.rmSync(dir,{recursive:true});
 const spki=crypto.createHash('sha256').update(new crypto.X509Certificate(tls.cert).publicKey.export({type:'spki',format:'der'})).digest('base64');
 const missing=[];
 const server=https.createServer(tls,(q,r)=>{const p=decodeURIComponent(new URL(q.url,'https://x').pathname);
  if(p==='/runtime-linux/status.json'&&!fs.existsSync(path.join(process.env.RUNTIME,p)))return r.writeHead(200,{'content-type':'application/json'}).end('{"versions":{"v0.2.0-rc.1":{"state":"hosted"}}}');
  let f=p.startsWith(BASE)?path.join(process.env.SITE,p.slice(BASE.length)):path.join(process.env.RUNTIME,p);if(p.endsWith('/'))f=path.join(f,'index.html');
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){missing.push(p);return r.writeHead(404).end();}
  const b=fs.readFileSync(f);r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','content-length':b.length,'cache-control':'max-age=600'}).end(b)});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 // The browser's only way out: the live host name leads to the server above, and
 // every other host is refused.
 const proxy=http.createServer((q,r)=>{missing.push('refused '+q.url);r.writeHead(403).end();});
 proxy.on('connect',(q,socket)=>{socket.on('error',()=>{});
  if(q.url!==HOST+':443'){missing.push('refused '+q.url);return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');}
  const to=net.connect(server.address().port,'127.0.0.1',()=>{socket.write('HTTP/1.1 200 OK\r\n\r\n');to.pipe(socket);socket.pipe(to);});to.on('error',()=>socket.destroy());});
 await new Promise(ok=>proxy.listen(0,'127.0.0.1',ok));
 return {missing,close(){proxy.close();server.close();},options:{proxy:{server:'http://127.0.0.1:'+proxy.address().port},args:['--ignore-certificate-errors-spki-list='+spki]}};
}

(async()=>{
 const own=process.env.SITE?await local():null;
 const b=await playwright[engine].launch({...own?.options,...(engine==='chromium'&&process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})});
 const ctx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:2,hasTouch:true,...(engine==='firefox'?{}:{isMobile:true})});const page=await ctx.newPage();
 // Taking a screenshot adds a style to the page, which the page's own policy may refuse.
 // Chrome asks for the site's favicon.ico, which no page here names and the site does not have.
 let shooting=false;const errors=[],during=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&m.location()?.url!=='https://'+HOST+'/favicon.ico')(shooting?during:errors).push(m.text()+' '+(m.location()?.url??''))});
 const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push(r.status()+' '+r.url())});page.on('dialog',d=>d.accept());
 // What the live C Foundry course keeps in this browser, on the same site.
 const kept={'c-foundry:pilot:values-2':'{"done":true}','c-foundry:compiler':'tinycc'};
 await page.addInitScript(([c,first,kept])=>{for(const k in kept)localStorage.setItem(k,kept[k]);
  if(!first)localStorage.setItem('typed-input-prototype:code-runner-intro:1','1');if(c==='tinycc')localStorage.setItem('typed-input-prototype:compiler','tinycc')},[comp,first,kept]);
 await page.goto(URL_);assert.equal(await page.title(),'Prototype: typed input (not a course)');
 await page.waitForFunction(()=>document.querySelector('[data-build]').getAttribute('aria-disabled')==='false');
 const status=()=>page.textContent(L+'[data-status]'),out=()=>page.textContent(L+'[data-output]');
 const until=async(re,name)=>{const t=Date.now();await page.waitForFunction(([s,re])=>new RegExp(re).test(document.querySelector(s).textContent),[L+'[data-status]',re.source],{timeout:240000,polling:20});console.log(`${engine} ${comp} ${W} ${name}: ${Date.now()-t} ms  | ${await status()}`)};
 const shot=async(name,sel)=>{if(!shots)return;await page.waitForTimeout(100);shooting=true;await page.screenshot({path:`${OUT}${name}-${W}.png`});if(sel)await page.locator(sel).screenshot({path:`${OUT}${name}-part-${W}.png`});await page.waitForTimeout(100);shooting=false;};
 const overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no sideways scroll');
 const F=L+'.program-row input';const enter=async(t,tap)=>{await page.fill(F,t);tap?await page.tap(L+'.program-enter'):await page.press(F,'Enter')};
 const focused=()=>page.evaluate(()=>document.activeElement.matches('.program-row input'));
 const sizes=async sel=>page.$$eval(sel,n=>n.filter(x=>x.offsetParent).map(x=>[x.textContent.trim().slice(0,20)||x.tagName,Math.round(x.getBoundingClientRect().height)]));
 await page.check(L+'input[value=A]');
 await page.tap(L+'[data-build]');
 if(first){
  // A first visit shows the introduction while Linux starts. Leave it at once.
  await page.locator('#code-runner-intro-dialog[open]').waitFor();
  assert.ok(await page.locator('#code-runner-intro-dialog a[href*="complete-corresponding-source"]').count(),'the introduction carries the source links');
  await shot('0-first-visit');await page.tap('#code-runner-intro-dialog [data-intro-back]');
 }
 await until(/waiting for you/,'first build to first question');
 assert.equal(await out(),'Number from 1 to 10: ');assert.ok(await focused(),'the field has the focus');
 assert.equal(await page.getAttribute(F,'inputmode'),'numeric');await overflow();
 assert.equal(await page.evaluate(()=>{const b=document.querySelector('.program-input').getBoundingClientRect(),c=document.querySelector('.program-enter').getBoundingClientRect(),o=document.querySelector('[data-output]').getBoundingClientRect();return c.right<b.right&&Math.abs(o.bottom-b.top)<2}),true,'the field joins the output and fits');
 await page.waitForTimeout(300);await shot('1-question');
 // The room that a phone's keyboard leaves: about 45% of the screen.
 const room=async name=>{await page.setViewportSize({width:W,height:Math.round(H*.45)});await page.waitForTimeout(200);
   const v=await page.evaluate(()=>{const o=document.querySelector('[data-output]').getBoundingClientRect(),e=document.querySelector('.program-enter').getBoundingClientRect();return {question:o.bottom-40,enter:e.bottom,height:innerHeight}});
   assert.ok(v.question>=0&&v.enter<=v.height,'the question and Enter stay in view: '+JSON.stringify(v));await shot(name)};
 await room('1b-question-in-keyboard-room');await page.setViewportSize({width:W,height:H});
 let before;const turn=async(t,want,tap)=>{before=await out();const s=Date.now();await enter(t,tap);assert.equal(await out(),before+t+'\n','the typed line shows at once');
   await page.waitForFunction(([s,w])=>document.querySelector(s).textContent===w,[L+'[data-output]',before+t+'\n'+want],{timeout:20000,polling:10});return Date.now()-s};
 const ms=[];ms.push(await turn('11','1 to 10, please: '));assert.ok(await focused());
 await page.waitForFunction(s=>/1 to 10, please/.test(document.querySelector(s).textContent),L+'[data-status]');
 await page.tap(L+'[data-keys]');assert.equal(await page.getAttribute(F,'inputmode'),'text');assert.ok(await focused(),'changing keys keeps the focus');
 ms.push(await turn('abc','1 to 10, please: ',true));assert.ok(await focused(),'tapping Enter keeps the focus');
 await page.waitForFunction(s=>/waiting for you/.test(document.querySelector(s).textContent),L+'[data-status]');
 await enter('');await until(/still waiting/,'an empty line');
 await page.waitForTimeout(12000);assert.match(await status(),/still waiting/,'12 s of waiting is not a time-out');
 console.log('targets',JSON.stringify(await sizes('.program-input input,.program-input button')));
 await room('2-asked-again-in-keyboard-room');await page.setViewportSize({width:W,height:H});await shot('2-asked-again');
 ms.push(await turn('7','You chose 7.\n'));console.log('turn ms',ms.join(' '));
 await until(/The program ended/,'end');assert.equal(await page.isVisible('.program-input'),false);
 assert.match(await page.textContent(L+'[data-predict-feedback]'),/You chose A/);assert.ok(await page.isVisible(L+'[data-fix]'));
 await shot('3-ended');
 // a line entered early waits for its question
 await page.tap(L+'[data-run]');await until(/waiting for you/,'run again');
 await page.evaluate(s=>{const i=document.querySelector(s),f=i.form;for(const v of['20','x','3']){i.value=v;f.requestSubmit()}},F);
 await until(/The program ended/,'three lines typed ahead');
 assert.equal(await out(),'Number from 1 to 10: 20\n1 to 10, please: x\n1 to 10, please: 3\nYou chose 3.\n');
 // stop while waiting
 await page.tap(L+'[data-run]');await until(/waiting for you/,'run again');await page.tap(L+'[data-stop]');await until(/You stopped the program/,'stop while waiting');
 // fix
 await page.tap(L+'[data-fix-load]');assert.ok(await page.isVisible(L+'[data-check]'));
 await page.tap(L+'[data-build]');await until(/waiting for you/,'build the faulty program');await enter('two');await until(/kept printing/,'a word floods, and is stopped');
 assert.match(await out(),/more characters/);await overflow();await shot('4-flood');
 const code=L+'[data-code]',faulty=await page.inputValue(code);
 const check=async(name,src,pass,want)=>{await page.fill(code,src);const s=Date.now();await page.tap(L+'[data-check]');
   await page.waitForFunction(s=>!document.querySelector(s).hidden,L+'[data-fix-feedback]',{timeout:240000,polling:20});
   const t=(await page.innerText(L+'[data-fix-feedback]')).replace(/\s+/g,' ');console.log(`${engine} ${comp} check "${name}": ${Date.now()-s} ms | ${await status()} | ${t.slice(0,240)}`);
   assert.equal(t.startsWith('Fixed.'),pass,name);if(want)assert.match(t,want,name);await overflow()};
 const loop='        printf("1 to 4, please: ");\n';const at=(x)=>{assert.ok(faulty.includes(loop));return faulty.replace(loop,x+loop)};
 await check('faulty as loaded',faulty,false,/After the check typed “two”, your program kept printing and never stopped/);await shot('5-check-failed',L+'[data-fix-feedback]');
 if(process.env.ALL){
 await check('one getchar',at('        getchar();\n'),false);
 await check('accepts 5',at("        while (getchar() != '\\n') {\n        }\n").replace('> 4','> 5'),false,/typed “5”, your program ended/);
 await check('refuses 4',at("        while (getchar() != '\\n') {\n        }\n").replace('> 4','> 3'),false);
 await check('gives up',at('        break;\n'),false);
 await check('fflush(stdin)',at('        fflush(stdin);\n'),false);
 await check('loop',at('        while (1) { }\n'),false,/a loop that never ends inside.*ran on without ending/);
 await check('four getchars',at('        getchar(); getchar();\n        getchar(); getchar();\n'),false,/waited without asking again/);
 await check('one word thrown away',at('        scanf("%*s");\n'),false,/waited without asking again.*typed “0”/);
 await check('question reworded',at("        while (getchar() != '\\n') {\n        }\n").replace('1 to 4, please','Again'),false,/must stay as it was.*did not print what it should/);
 await check('fix fgets in the loop',at('        char rest[100];\n        fgets(rest, 100, stdin);\n'),true);
 await check('build error',at('        getchar()\n'),false);
 await check('crash',at('        *(volatile int *)0 = 1;\n'),false);
 await check('fix fgets',`#include <stdio.h>

int main(void) {
    char line[100];
    int tickets = 0;
    printf("Tickets, 1 to 4: ");
    while (fgets(line, sizeof line, stdin) != NULL) {
        if (sscanf(line, "%d", &tickets) == 1 && tickets >= 1 && tickets <= 4) {
            break;
        }
        printf("1 to 4, please: ");
    }
    printf("Tickets: %d\\n", tickets);
    return 0;
}
`,true);
 await check('fix scanf set',at('        scanf("%*[^\\n]");\n'),true);
 await check('fix after the question',faulty.replace(loop,loop+"        while (getchar() != '\\n') {\n        }\n"),true);
 await check('fix with EOF',at("        int c;\n        while ((c = getchar()) != '\\n' && c != EOF) { }\n"),true);
 }
 await check('fix',at("        while (getchar() != '\\n') {\n        }\n"),true);
 assert.ok(await page.isVisible(L+'[data-donebar]'));await shot('6-fixed',L+'[data-fix-feedback]');
 // stop a silent loop without stopping Linux
 await page.fill(code,at('        while (1) { }\n'));await page.tap(L+'[data-build]');await until(/waiting for you/,'loop build');await enter('9');await page.waitForTimeout(900);
 const s=Date.now();await page.tap(L+'[data-stop]');await until(/You stopped/,'stop a loop');console.log('stop ms',Date.now()-s);
 await page.tap(L+'[data-run]');await until(/waiting for you/,'Linux still has the program');await enter('9');await until(/It ran for 10 seconds/,'time limit');
 // The other course's saved work on this site is untouched.
 const store=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
 assert.deepEqual(Object.fromEntries(Object.entries(store).filter(([k])=>k.startsWith('c-foundry'))),kept);
 console.log('keys',Object.keys(store).filter(k=>!k.startsWith('c-foundry')).join(' '));
 if(own)console.log('not found',JSON.stringify(own.missing));
 console.log('failed requests',JSON.stringify(failed));console.log('errors during screenshots',JSON.stringify([...new Set(during)]));
 console.log('errors',JSON.stringify(errors));assert.deepEqual(errors,[]);console.log('PASS',engine,comp,W,first?'first visit':'');
 await b.close();own?.close();process.exit(0);
})().catch(e=>{console.error('FAIL',e);process.exit(1)});

// Opens the prototype page for the tests in this folder. By default it opens the
// live page. With SITE (the staged site) and RUNTIME (a folder that holds
// runtime-linux/VERSION/ as published), Chromium gets both from this machine
// under the live addresses, and nothing from the network.
// BROWSER=chromium|firefox|webkit. FONT="DejaVu Sans" shows the text in that
// font, because each phone and computer has its own.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const https=require('node:https'),http=require('node:http'),net=require('node:net'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const playwright=require('playwright');
const engine=process.env.BROWSER||'chromium';
const HOST='snowch-labs.github.io',BASE='/pipeline-sandbox-course/',PAGE='https://'+HOST+BASE+'typed-input/';
const HEIGHTS={320:640,390:844,430:932,820:1180},L='#lesson-1 ',KEY='typed-input-prototype:pilot:lesson-1';
const TYPES={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.txt':'text/plain'};

async function local(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'typed-input-')),key=dir+'/key.pem',cert=dir+'/cert.pem';
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,'-keyout',key,'-out',cert],{stdio:'ignore'});
 const tls={key:fs.readFileSync(key),cert:fs.readFileSync(cert)};fs.rmSync(dir,{recursive:true});
 const spki=crypto.createHash('sha256').update(new crypto.X509Certificate(tls.cert).publicKey.export({type:'spki',format:'der'})).digest('base64');
 const missing=[];
 // fault(path) may answer 'fail' (a 503) or 'stall' (no answer), as a poor network does.
 const own={missing,seen:[],fault:null};
 const server=https.createServer(tls,(q,r)=>{const p=decodeURIComponent(new URL(q.url,'https://x').pathname);own.seen.push(p);
  const fault=own.fault?.(p);if(fault==='fail')return r.writeHead(503).end();if(fault==='stall')return;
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
 return Object.assign(own,{close(){proxy.close();server.close();},options:{proxy:{server:'http://127.0.0.1:'+proxy.address().port},args:['--ignore-certificate-errors-spki-list='+spki]}});
}

async function launch(){
 const own=process.env.SITE?await local():null;
 const b=await playwright[engine].launch({...own?.options,...(engine==='chromium'&&process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})});
 return {b,own,async close(){await b.close();own?.close();}};
}
// A page as a learner's phone or tablet opens it. at: the rest of the address.
// size: a height other than the usual one. kept: what other pages on this site have saved.
// When a test fails, say what the page was doing.
let report=null;const fail=async e=>{await report?.();console.error('FAIL',e);process.exit(1);};
async function open({b},{width,compiler='tinycc',first=false,theme='light',kept={},at='',size,motion='reduce'}){
 const height=size??HEIGHTS[width];
 const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,colorScheme:theme,reducedMotion:motion,...(process.env.FONT?{bypassCSP:true}:{}),...(engine==='firefox'?{}:{isMobile:true})});const page=await ctx.newPage();
 // Taking a screenshot adds a style to the page, which the page's own policy may refuse.
 // Chrome asks for the site's favicon.ico, which no page here names and the site does not have.
 const seen={shooting:false,errors:[],during:[],failed:[],dialogs:[],answer:true};
 page.on('pageerror',e=>seen.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&m.location()?.url!=='https://'+HOST+'/favicon.ico')(seen.shooting?seen.during:seen.errors).push(m.text()+' '+(m.location()?.url??''))});
 // Which files the page still waits for, and which failed on the way.
 const open=new Map(),lost=[],start=Date.now();page.on('request',r=>open.set(r,Date.now()));page.on('requestfinished',r=>open.delete(r));page.on('requestfailed',r=>{open.delete(r);lost.push(r.url()+' '+r.failure()?.errorText)});
 page.on('response',r=>{if(r.status()>=400)seen.failed.push(r.status()+' '+r.url())});
 page.on('dialog',d=>{seen.dialogs.push(d.message());return seen.answer?d.accept():d.dismiss();});
 await page.addInitScript(([c,first,kept])=>{if(sessionStorage.getItem('test-set-up'))return;sessionStorage.setItem('test-set-up','1');for(const k in kept)localStorage.setItem(k,kept[k]);
  if(!first)for(const n of [1,2])localStorage.setItem('typed-input-prototype:code-runner-intro:'+n,'1');if(c==='tinycc')localStorage.setItem('typed-input-prototype:compiler','tinycc')},[compiler,first,kept]);
 await page.goto(PAGE+at);assert.equal(await page.title(),at.startsWith('steps')?'Prototype: a lesson in steps (not a course)':'Prototype: typed input (not a course)');
 const ready=()=>page.waitForFunction(()=>document.querySelector('[data-build]').getAttribute('aria-disabled')==='false');await ready();
 if(process.env.FONT){await page.addStyleTag({content:`body,button,input,summary,h1,h2{font-family:"${process.env.FONT}"!important}`});await page.waitForTimeout(100);}
 // What there is to see when a test fails: the page's words, how long each open request has waited, and what failed.
 const stuck=async()=>console.log('STUCK after '+Math.round((Date.now()-start)/1000)+' s:',JSON.stringify({pending:[...open].map(([r,at])=>[r.url(),Math.round((Date.now()-at)/1000)+' s']),lost,failed:seen.failed,errors:seen.errors,
  ...await page.evaluate(()=>({status:document.querySelector('[data-status]').textContent,runner:document.querySelector('#code-runner-summary')?.textContent,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.innerText.slice(0,200))})).catch(e=>({page:String(e)}))}));
 report=stuck;
 const text=s=>page.textContent(L+s);
 // visible: the words on screen; spoken: all the words, with those for a screen reader only.
 const until=(re,s='[data-status]')=>page.waitForFunction(([s,re])=>new RegExp(re).test(document.querySelector(s).textContent),[L+s,re.source],{timeout:240000,polling:20});
 const shot=async(file,sel)=>{await page.waitForTimeout(100);seen.shooting=true;await (sel?page.locator(sel):page).screenshot({path:file});await page.waitForTimeout(100);seen.shooting=false;};
 return {page,ctx,seen,width,height,text,until,shot,ready,field:L+'.program-row input'};
}
module.exports={assert,engine,launch,open,fail,L,KEY};

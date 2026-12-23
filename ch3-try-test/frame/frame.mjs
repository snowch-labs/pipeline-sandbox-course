// THE TESTING COPY ONLY. Runs the published runtime-linux release for the copy,
// and answers the same messages as the release's own frame.
//
// Why not the release's own frame: it looks for the Linux that the course saved
// on this device, and its service worker answers from that save. This page is
// outside that worker's folder, so each file comes from the network. It never
// opens the browser's caches, and it cannot save or remove anything.
const RUNTIME = 'runtime-linux', VERSION = new URL('./', import.meta.url).pathname.split('/').at(-2);
const BASE = new URL('/' + RUNTIME + '/' + VERSION + '/', location.origin).href;

let running = null, queue = Promise.resolve();
const refuse = (code, words) => Promise.reject(Object.assign(new Error(words), {code}));

// One script at a time.
function inTurn(script, input = '', options = {}) {
  if (!running) return refuse('not-started', 'Start Linux first.');
  const {guest} = running, job = queue.then(() => guest.run(String(script), String(input), options));
  queue = job.catch(() => {});
  return job;
}
// Typed input: the release's own console.mjs, as its own frame uses it.
async function terminal(name, args) {
  if (!running) return refuse('not-started', 'Start Linux first.');
  const current = running;
  current.console ??= (async () => {
    const {createConsole} = await import(BASE + 'console.mjs');
    const source = current.restored ? null : await (await fetch(BASE + 'console.c')).text();
    return createConsole({source, guest: {run: inTurn}, built: current.restored,
      compile: (from, to) => 'gcc -std=gnu17 -O1 -o ' + to + ' ' + from});
  })();
  current.console.catch(() => { current.console = null; });
  return (await current.console)[name](args);
}

const commands = {
  hello: async () => ({runtime: RUNTIME, version: VERSION, base: BASE, saved: 'none', features: ['console']}),
  status: async () => ({entry: null}),
  async start() {
    if (running) return {version: VERSION, restored: running.restored, already: true};
    const {launch} = await import(BASE + 'runtime.mjs');
    const owner = new AbortController();
    const {guest, restored} = await launch(owner.signal, () => {});
    running = {guest, restored, owner};
    return {version: VERSION, restored, saved: 'none'};
  },
  run: ({script, input = '', interrupt = false}) => inTurn(script, input, {signals: interrupt === true}),
  ...Object.fromEntries(['open', 'type', 'more', 'end', 'close', 'check'].map(name => [name, args => terminal(name, args)])),
  async stop() {
    if (!running) return {stopped: false};
    const {guest, owner} = running;
    running = null;
    owner.abort();
    await guest.close().catch(() => {});
    return {stopped: true};
  },
};

addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'connect' || !event.ports[0]) return;
  const [port] = event.ports;
  port.onmessage = async ({data}) => {
    const {id, cmd, args} = data ?? {};
    try {
      if (!Object.hasOwn(commands, cmd)) await refuse('unknown', 'The testing copy does not do this.');
      port.postMessage({id, ok: true, result: await commands[cmd](args ?? {})});
    } catch (error) {
      port.postMessage({id, ok: false, code: error?.code || 'failed', error: String(error?.message || error), detail: null});
    }
  };
  port.postMessage({id: 0, ok: true, result: {connected: true, version: VERSION}});
});
if (parent !== window) parent.postMessage({type: 'runtime-frame-ready', version: VERSION}, location.origin);

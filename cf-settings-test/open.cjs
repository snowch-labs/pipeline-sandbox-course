// The browser for the tests in this folder, and the address of the copy.
// typed-input-test/page.cjs says how SITE and RUNTIME serve both sites from this
// machine under their live addresses. Without them, the live pages are used.
const page = require('../typed-input-test/page.cjs');
const ROOT = 'https://snowch-labs.github.io/pipeline-sandbox-course/cf-settings/';
const RUNTIME = 'https://snowch-labs.github.io/runtime-linux/v0.2.0-rc.2/';
async function launch() {
  const opened = await page.launch();
  return {
    own: opened.own,
    newContext: options => opened.b.newContext(options),
    close: () => opened.close(),
  };
}
module.exports = {launch, ROOT, RUNTIME, engine: page.engine};

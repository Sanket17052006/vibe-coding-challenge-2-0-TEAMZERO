import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export async function checkRenderedTrialSquads(base, chrome) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const profile = await mkdtemp(resolve(".local-data", "trial-browser-"));
  const process = spawn(chrome, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0",
    "--no-first-run", "--no-default-browser-check", "--disable-background-networking", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let browserLog = "";
  process.stderr.on("data", chunk => { browserLog = (browserLog + chunk).slice(-1600); });
  let socket;
  const pending = new Map();
  const errors = [];
  let id = 0;
  function call(method, params = {}) {
    const requestId = ++id;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { pending.delete(requestId); reject(Error(`Chrome timed out: ${method}`)); }, 15000);
      pending.set(requestId, answer => {
        clearTimeout(timeout);
        if (answer.error) reject(Error(answer.error.message));
        else resolve(answer.result);
      });
      socket.send(JSON.stringify({ id: requestId, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.text + ": " + result.exceptionDetails.exception?.description);
    return result.result.value;
  }
  async function waitFor(expression, label) {
    for (let retry = 0; retry < 150; retry++) {
      try { if (await evaluate(expression)) return; }
      catch (error) { if (!String(error).includes("context")) throw error; }
      await delay(200);
    }
    throw Error(`Browser did not display ${label}`);
  }
  function clickAria(label) {
    return evaluate(`document.querySelector('[aria-label="' + ${JSON.stringify(label)} + '"]').click()`);
  }
  try {
    let port;
    for (let attempt = 0; !port && attempt < 80; attempt++) {
      port = await readFile(join(profile, "DevToolsActivePort"), "utf8").then(text => text.split(/\r?\n/)[0]).catch(() => null);
      if (!port) await delay(150);
    }
    assert.ok(port, "Chrome debug connection unavailable: " + browserLog);
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
    socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    socket.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
      } else if (message.method === "Runtime.exceptionThrown") {
        errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      }
    });
    await call("Runtime.enable");
    await call("Network.enable");
    await call("Page.enable");

    for (const [role, width] of [["Coach", 1440], ["Scout", 768], ["Player", 390]]) {
      const label = `Continue as demo ${role}`;
      await call("Network.clearBrowserCookies");
      await call("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await call("Page.navigate", { url: base });
      await waitFor("!!document.querySelector('.demo-account-selector')", "demo buttons");
      assert.equal(await evaluate("document.querySelectorAll('.demo-account-selector button').length"), 3);
      await clickAria(label);
      const nav = "[...document.querySelectorAll('aside button,nav button')].find(button=>button.textContent.includes('Trials'))";
      await waitFor(`!!(${nav})`, `${role} trial navigation`);
      await evaluate(`(${nav}).click()`);
      await waitFor("!!document.querySelector('.trial-squad-card')", `${role} trial history`);
      if (role === "Player") {
        assert.match(await evaluate("document.querySelector('.trial-squads').innerText"), /My Trial Results[\s\S]+IN[\s\S]+Final/);
        assert.equal(await evaluate("document.querySelectorAll('.squad-player').length"), 0);
      } else {
        await waitFor("!!document.querySelector('.squad-performance summary')", "player performance cards");
        await evaluate("document.querySelector('.squad-performance summary').click()");
        assert.ok(await evaluate("document.querySelector('.squad-performance').open"));
        assert.ok(await evaluate("document.querySelectorAll('.squad-comparison li').length > 0"));
        if (role === "Scout") assert.equal(await evaluate("document.querySelectorAll('.squad-generate,.squad-replacement,.squad-lock').length"), 0);
        if (role === "Coach") {
          await evaluate(`(()=>{const filter=document.querySelector('.squad-filters select');filter.value='Football';filter.dispatchEvent(new Event('change',{bubbles:true}));})()`);
          await waitFor("document.querySelector('.trial-squad-card h3')?.textContent.includes('Football')", "Football filter");
          await evaluate(`(()=>{const history=document.querySelectorAll('.squad-filters select')[1];const draft=[...history.options].find(option=>option.textContent.includes('Draft'));history.value=draft.value;history.dispatchEvent(new Event('change',{bubbles:true}));})()`);
          await waitFor("[...document.querySelectorAll('.trial-squads button')].some(button=>button.textContent==='Lock squad')", "draft lock action");
          await evaluate("[...document.querySelectorAll('.trial-squads button')].find(button=>button.textContent==='Lock squad').click()");
          await waitFor("document.querySelector('.squad-lock').open", "lock confirmation");
          await evaluate("document.querySelector('.squad-lock button').click()");
          await waitFor("!document.querySelector('.squad-lock').open", "cancelled confirmation");
        }
      }
      assert.ok(await evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), `${role} has horizontal page overflow at ${width}px`);
      console.log(`Chrome ${width}px: ${role} demo button, trial navigation and role-specific rendered view passed.`);
    }
    assert.deepEqual(errors, [], "Browser raised runtime exceptions");
  } finally {
    socket?.close();
    if (process.exitCode === null) process.kill();
  }
}

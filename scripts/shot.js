/*
 * shot.js —— 用 Chrome DevTools Protocol 做真实设备模拟截图 + 布局探测
 *
 * 为什么不用 --window-size：Chrome 有最小窗口宽度（实测 ~504px），
 * 传 390 会被夹大，移动端断点根本测不到。CDP 的 Emulation.setDeviceMetricsOverride
 * 才能把 CSS 视口真正设成 390。
 *
 * 用法：
 *   node scripts/shot.js <url> <out.png> [width] [height] [dpr] [--probe]
 *   node scripts/shot.js "file:///.../index.html#/analysis/distribution" _m.png 390 844 2 --probe
 *
 * 输出：截图文件；带 --probe 时把布局溢出探测结果打到 stdout（PROBE 行）。
 */
const http = require('http');
const fs = require('fs');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333 + Math.floor(Math.random() * 200);

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const flags = process.argv.slice(2).filter(a => a.startsWith('--'));
const url = args[0];
const out = args[1];
const W = parseInt(args[2] || '390', 10);
const H = parseInt(args[3] || '844', 10);
const DPR = parseFloat(args[4] || '2');
const doProbe = flags.includes('--probe');
// --dl=DIR：把下载重定向到指定目录，用来验证「导出」是否真的产出文件
const dlFlag = process.argv.slice(2).find(a => a.startsWith('--dl='));
const dlDir = dlFlag ? dlFlag.slice(5) : null;

if (!url || !out) {
  console.error('用法: node scripts/shot.js <url> <out.png> [w] [h] [dpr] [--probe]');
  process.exit(1);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function getJson(p) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, r => {
      let d = '';
      r.on('data', c => (d += c));
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res(d); } });
    }).on('error', rej);
  });
}

/* ---------- 极简 CDP 客户端 ---------- */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.waiters = {};
    this.events = {};
    ws.addEventListener('message', ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.id && this.waiters[msg.id]) {
        const w = this.waiters[msg.id];
        delete this.waiters[msg.id];
        msg.error ? w.rej(new Error(msg.error.message)) : w.res(msg.result);
      } else if (msg.method && this.events[msg.method]) {
        this.events[msg.method].forEach(fn => fn(msg.params));
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    return new Promise((res, rej) => { this.waiters[id] = { res, rej }; });
  }
  on(method, fn) {
    (this.events[method] = this.events[method] || []).push(fn);
  }
}

const PROBE_EXPR = `(function(){
  var W = document.documentElement.clientWidth;
  var out = [];
  var all = document.querySelectorAll('#app *, #login *');
  for (var i=0;i<all.length;i++){
    var el = all[i], r = el.getBoundingClientRect();
    if (r.right > W + 0.5 && r.width > 0 && r.height > 0) {
      var cls = (el.className||'').toString().split(' ').slice(0,2).join('.');
      out.push(el.tagName.toLowerCase() + (el.id?('#'+el.id):'') + (cls?('.'+cls):'') +
               ' w=' + Math.round(r.width) + ' r=' + Math.round(r.right));
    }
  }
  return JSON.stringify({ W: W, scroll: document.documentElement.scrollWidth,
                          hash: location.hash, errs: window.__errs || [],
                          n: out.length, list: out.slice(0, 16) });
})()`;

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + require('os').tmpdir() + '/shot-profile-' + PORT,
    '--allow-file-access-from-files',
    '--no-first-run', '--no-default-browser-check',
    'about:blank'
  ], { stdio: 'ignore' });

  let info = null;
  for (let i = 0; i < 60; i++) {
    try { info = await getJson('/json/version'); break; } catch (e) { await sleep(200); }
  }
  if (!info) { console.error('Chrome 未能启动'); chrome.kill(); process.exit(1); }

  const target = await new Promise((res, rej) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/json/new?about:blank', method: 'PUT' },
      r => { let d = ''; r.on('data', c => (d += c)); r.on('end', () => res(JSON.parse(d))); });
    req.on('error', rej); req.end();
  });

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);

  await cdp.send('Page.enable');
  if (dlDir) {
    if (!fs.existsSync(dlDir)) fs.mkdirSync(dlDir, { recursive: true });
    // Page.setDownloadBehavior 已废弃，新的在 Browser 域，得另开一条到浏览器目标的连接
    try {
      const bws = new WebSocket(info.webSocketDebuggerUrl);
      await new Promise((res, rej) => { bws.addEventListener('open', res); bws.addEventListener('error', rej); });
      const bcdp = new CDP(bws);
      await bcdp.send('Browser.setDownloadBehavior', {
        behavior: 'allow', downloadPath: dlDir, eventsEnabled: true
      });
      bws.close();
    } catch (e) {
      console.log('DL-SETUP-FAIL ' + e.message);
    }
  }
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.consoleAPICalled', p => {
    if (p.type === 'error') {
      (global.__errs = global.__errs || []).push((p.args || []).map(a => a.value || a.description || '').join(' ').slice(0, 160));
    }
  });
  cdp.on('Runtime.exceptionThrown', p => {
    (global.__errs = global.__errs || []).push('EXC ' + (p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text || '').slice(0, 160));
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: DPR, mobile: W < 768
  });
  await cdp.send('Emulation.setEmulatedMedia', {
    media: flags.includes('--print') ? 'print' : 'screen',
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });

  // 先加载一次（无 hash），写入登录态 → reload 变已登录 → 再设 hash（若先设 hash，
  // 未登录状态下 router 会把它改写成 #/login?next=…，登录后又被拉回 dashboard）
  const cleanUrl = url.split('#')[0];
  const hash = url.indexOf('#') >= 0 ? url.slice(url.indexOf('#')) : '';
  await cdp.send('Page.navigate', { url: cleanUrl });
  await sleep(900);
  await cdp.send('Runtime.evaluate', {
    expression: "localStorage.setItem('jdas:v1:session', JSON.stringify('u-admin'))"
  });
  await cdp.send('Page.reload', { ignoreCache: false });
  await sleep(1200);
  if (hash) {
    await cdp.send('Runtime.evaluate', { expression: 'location.hash = ' + JSON.stringify(hash) });
    await sleep(900);
  }

  if (doProbe) {
    const r = await cdp.send('Runtime.evaluate', { expression: PROBE_EXPR, returnByValue: true });
    const v = r.result && r.result.value;
    console.log('PROBE ' + v);
  }
  if (global.__errs && global.__errs.length) {
    console.log('CONSOLE-ERRORS ' + JSON.stringify(global.__errs.slice(0, 8)));
  }

  // --tap="<selector>"：用浏览器原生鼠标事件点一下元素中心。
  // 必须走 Input.dispatchMouseEvent —— 用 dispatchEvent 造 MouseEvent 时，
  // label 内的 checkbox 会被激活两次（勾上又取消），测出来的行为和真人不一样。
  const tapFlag = process.argv.slice(2).find(a => a.startsWith('--tap='));
  if (tapFlag) {
    // 多个选择器用 || 分隔，按顺序点（每一步之间等 400ms，够 DOM 更新）
    for (const sel of tapFlag.slice(6).split('||')) {
      const box = await cdp.send('Runtime.evaluate', {
        expression: `(function(){var e=document.querySelector(${JSON.stringify(sel)});
          if(!e) return null; var r=e.getBoundingClientRect();
          return {x:r.left+r.width/2, y:r.top+r.height/2};})()`,
        returnByValue: true
      });
      const pt = box.result && box.result.value;
      if (!pt) {
        console.log('TAP (未找到 ' + sel + ')');
        break;
      }
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', {
          type, x: pt.x, y: pt.y, button: 'left', clickCount: 1
        });
      }
      console.log('TAP ' + sel + ' @' + Math.round(pt.x) + ',' + Math.round(pt.y));
      await sleep(400);
    }
  }

  // --js="<expr>"：在页面里求值并打印结果，用来做交互/可访问性断言
  const jsFlag = process.argv.slice(2).find(a => a.startsWith('--js='));
  if (jsFlag) {
    const expr = jsFlag.slice(5);
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    console.log('EVAL ' + JSON.stringify(r.result && (r.result.value !== undefined ? r.result.value : r.result.description)));
    await sleep(300);
  }

  if (dlDir) {
    await sleep(1400);
    const files = fs.readdirSync(dlDir).filter(f => !/\.crdownload$/.test(f));
    files.forEach(f => console.log('DL ' + f + '  ' + fs.statSync(dlDir + '/' + f).size + ' bytes'));
    if (!files.length) console.log('DL (空目录)');
  }

  const metrics = await cdp.send('Page.getLayoutMetrics');
  const ch = Math.ceil(metrics.cssContentSize.height);
  // --viewport 只截当前视口（看得见的那一屏），配合 --js 里 scrollTo 可以截页面中段
  const full = !flags.includes('--viewport');
  const sy = (await cdp.send('Runtime.evaluate', { expression: 'window.scrollY', returnByValue: true })).result.value || 0;
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: full,
    clip: { x: 0, y: full ? 0 : sy, width: W, height: full ? Math.min(ch, 5000) : H, scale: 1 }
  });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('shot -> ' + out + '  (' + W + 'x' + Math.min(ch, 5000) + ' @' + DPR + 'x)');

  ws.close();
  chrome.kill();
  process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });

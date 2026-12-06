/* 批注器：在页面上点「问题所在的那一块」，写一句话，跨页累积后导出 Markdown。
   实现上只在 document 的捕获阶段拦事件 —— 现有交互（导航 / 图表下钻 / 抽屉 / 滑块）
   全是冒泡或元素级监听，捕获阶段拦一次就全挡住，不用改 core.js 和各视图。
   关掉模式后不注册任何拦截，对页面零影响。 */
(function () {
  'use strict';
  if (!window.App || !App.dom || !App.utils || !App.storage) return;

  var A = App.anno = {};
  var h = App.dom.h, U = App.utils, S = App.storage;

  /* ---------------- 常量 ---------------- */
  var KEY = 'annotations';
  var TAGS = ['样式', '文案', '交互', '数据', '逻辑'];

  // 自己的 UI：任何情况下都放行，否则连编辑框都点不进去
  var UI_SEL = '.anno-dock,.anno-panel,.anno-editor,.anno-pins,.anno-hl';
  // 逃生口：批注模式下仍要点得动的东西，否则换不了页、关不了抽屉、关不了弹窗
  // .filterbar .pop-btn 也要放行：批注时常常要换个观测范围再接着记（滑块仍禁用，免得误拖）
  var PASS_SEL = '#hamburger,.side-nav a.nav-item,#userMini,#topUser,.pop-panel,.toast,.modal-mask,.icon-btn,.filterbar .pop-btn,' +
    '.drawer-pick,.drawer-sheet';   // 抽屉里「选中→加为能力」的浮条和表单：批注模式下也得点得动
  // 「一块内容」：点在里面的任何位置都算点在整块上，比逐个 div 好理解
  var BLOCK_SEL = '.bar-row,.stack-row,.dv-row,.pos-card,.entry,.kpi,.req-row,.ds-row,.q-item,' +
    '.tbl tr,.notice,.page-head,.section-title,.card-head,.step,.seg,.filterbar,' +
    '.drawer-head,.meta-grid,.jd-text,.chip,.badge,.empty,.btn,.nav-item,.user-mini';
  // 状态类不进选择器，否则「选中态」一变选择器就失效
  var STATE_CLS = { on: 1, hidden: 1, open: 1, clickable: 1, tmp: 1, hover: 1, lost: 1, drift: 1, done: 1 };
  var VIEW_FILE = {
    dashboard: 'assets/js/views/dashboard.js', dist: 'assets/js/views/distribution.js',
    distDir: 'assets/js/views/distribution.js', cap: 'assets/js/views/capability.js',
    capGroup: 'assets/js/views/capability.js', capReq: 'assets/js/views/capability.js',
    portrait: 'assets/js/views/portrait.js', portraitDir: 'assets/js/views/portrait.js',
    compare: 'assets/js/views/compare.js', data: 'assets/js/views/data.js',
    upload: 'assets/js/views/data.js', quality: 'assets/js/views/quality.js',
    dict: 'assets/js/views/dict.js', me: 'assets/js/views/me.js',
    debug: 'assets/js/views/debug.js', login: 'assets/js/views/login.js',
    notfound: 'assets/js/app.js'
  };

  /* ---------------- 状态 ---------------- */
  var DB = { v: 1, nextSeq: 0, notes: [] };
  var st = {
    inited: false, on: false, panel: false, editor: null,
    hover: null, focusBack: null, mo: null, burstEnd: 0, savedOnce: false
  };
  var el = {};          // UI 节点引用
  var pinNodes = {};    // id -> 角标节点

  /* ---------------- 存储（单键整存整取，多标签页后写覆盖先写） ---------------- */
  function load() {
    var o = S.get(KEY, null);
    if (o && o.notes && o.notes.length !== undefined) {
      DB = { v: 1, nextSeq: o.nextSeq || 0, notes: o.notes };
      // 老数据兼容：补 seq / tags / status
      DB.notes.forEach(function (n, i) {
        if (typeof n.seq !== 'number') n.seq = i + 1;
        if (!n.id) n.id = 'n' + n.seq;
        if (!n.tags) n.tags = [];
        if (!n.status) n.status = 'open';
        if (n.seq > DB.nextSeq) DB.nextSeq = n.seq;
      });
    } else {
      DB = { v: 1, nextSeq: 0, notes: [] };
    }
  }

  function save() {
    var ok = S.set(KEY, DB);
    // storage.set 自己已经 toast 过一次，这里只补一句"会丢"的后果，不重复弹
    if (!ok && !st.savedOnce) {
      st.savedOnce = true;
      App.ui.toast('本地存储写不进去了，这批批注只在本页有效，建议先导出', 'err');
    }
    return ok;
  }

  function nextSeq() { DB.nextSeq += 1; return DB.nextSeq; }

  function openNotes() {
    return DB.notes.filter(function (n) { return n.status === 'open'; });
  }

  /* ---------------- 小工具 ---------------- */
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function each(list, fn) { for (var i = 0; i < list.length; i++) fn(list[i], i); }
  function cssEsc(s) { return String(s).replace(/[^\w-]/g, '\\$&'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
      pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtStamp(ts) {
    var d = new Date(ts);
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' +
      pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function oneLine(s, max) {
    var t = norm(s).replace(/\|/g, '\\|');
    return t.length > max ? t.slice(0, max) + '…' : t;
  }
  function pageKey() {
    var r = App.state.route;
    if (r && r.path) return r.path;
    return (location.hash || '#/dashboard').replace(/^#/, '').replace(/\?.*$/, '');
  }
  function crumbText() {
    var c = document.getElementById('crumb');
    return c ? norm(c.textContent).replace(/\s*\/\s*/g, ' / ') : '';
  }
  function cleanCls(node) {
    var out = [], list = node.classList || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || STATE_CLS[c] || c.indexOf('anno-') === 0) continue;
      out.push(c);
    }
    return out.slice(0, 3);
  }
  function snippetOf(node) { return norm(node.textContent).slice(0, 160); }
  function htmlOf(node) {
    var s = String(node.outerHTML || '');
    s = s.replace(/\s+/g, ' ').replace(/>\s+</g, '><');
    return s.length > 320 ? s.slice(0, 320) + '…' : s;
  }

  /* ---------------- 选择器 ---------------- */
  function nthOfType(node) {
    var i = 1, s = node;
    while ((s = s.previousElementSibling)) if (s.tagName === node.tagName) i++;
    return i;
  }
  function uniqueIn(root, sel, target) {
    try {
      var list = root.querySelectorAll(sel);
      return list.length === 1 && list[0] === target;
    } catch (e) { return false; }
  }
  /* 用后代选择器（空格）而不是直接子代（>）：这样「拼到某层已经唯一」就可以停，
     不必一路连到 root 的直接子节点。每一级都用 querySelectorAll 验证唯一性，
     所以精度不打折 —— 只是看起来比 devtools 的路径略短。 */
  function cssPath(node) {
    var root = node.closest('#drawerMask') || node.closest('#view') || node.closest('#login') || node.closest('#app') || document.body;
    var rootSel = root.id ? '#' + cssEsc(root.id) : '';
    var pre = rootSel ? rootSel + ' ' : '';
    var parts = [], cur = node, depth = 0;

    while (cur && cur !== root && cur.nodeType === 1 && depth < 9) {
      var tag = cur.tagName.toLowerCase();
      var cls = cleanCls(cur);
      var base = tag + (cls.length ? '.' + cls.join('.') : '');
      parts.unshift(base);
      if (uniqueIn(document, pre + parts.join(' '), node)) break;
      parts[0] = base + ':nth-of-type(' + nthOfType(cur) + ')';
      if (uniqueIn(document, pre + parts.join(' '), node)) break;
      cur = cur.parentElement;
      depth++;
    }
    if (!parts.length) return rootSel || 'body';
    return pre + parts.join(' ');
  }

  /* 区域标题链：比选择器更能让我看懂「这是页面哪一块」。
     只取标题本身，绝不拼大段正文，否则一行里塞进 200 字反而没法读。 */
  function sectionOf(node) {
    var chain = [];
    function push(s) {
      s = norm(s);
      if (!s) return;
      if (s.length > 22) s = s.slice(0, 22) + '…';
      if (chain.indexOf(s) < 0) chain.push(s);
    }

    var ph = document.querySelector('.page-head');
    if (ph) { var h1 = ph.querySelector('h1'); push(h1 ? h1.textContent : ph.textContent); }
    var card = node.closest ? node.closest('.card') : null;
    if (card) { var ch = card.querySelector('.card-head h3'); if (ch) push(ch.textContent); }

    var cur = node, guard = 0;
    while (cur && cur !== document.body && guard++ < 6) {
      var sib = cur.previousElementSibling, steps = 0, hit = null;
      while (sib && steps++ < 24) {
        if (sib.classList && (sib.classList.contains('section-title') || sib.classList.contains('page-head'))) {
          hit = sib; break;
        }
        sib = sib.previousElementSibling;
      }
      if (hit) {
        var hs = hit.querySelector('h1,h2,h3');
        push(hs ? hs.textContent : hit.textContent);
      }
      cur = cur.parentElement;
    }

    // 最后一级：优先用元素内的标题；没有标题就取短前缀。
    // 纯数字的「标题」多半是计数徽标（如 .stack-row 里的 <b>36</b>），留着没用。
    var ownText = '';
    var own = node.querySelector ? node.querySelector('h1,h2,h3,h4') : null;
    if (own) ownText = norm(own.textContent);
    if (!ownText) {
      var raw = norm(node.textContent);
      ownText = raw.length <= 60 ? raw : raw.slice(0, 20);
    }
    if (/^[\d\s.,%+\-/]+$/.test(ownText)) ownText = '';
    push(ownText);
    return chain.join(' › ');
  }

  function rootOf(container) {
    if (!container) return null;
    return document.getElementById(container.replace('#', ''));
  }

  /* 三态：exact（可能 drift）/ text（文本兜底）/ notfound（失效） */
  A.resolve = function (n) {
    if (n.kind === 'page') return { ok: true, el: null, mode: 'page' };
    var node = null;
    try { node = document.querySelector(n.selector); } catch (e) { node = null; }
    if (node) {
      var drift = !!n.textKey && norm(node.textContent).indexOf(n.textKey) < 0;
      return { ok: true, el: node, mode: 'exact', drift: drift };
    }
    if (n.textKey) {
      var root = rootOf(n.container) || document;
      var sel = n.tag + (n.cls0 ? '.' + cssEsc(n.cls0) : '');
      var pool = [];
      try { pool = root.querySelectorAll(sel); } catch (e2) { pool = []; }
      var hit = [];
      each(pool, function (p) { if (norm(p.textContent).indexOf(n.textKey) >= 0) hit.push(p); });
      if (hit.length === 1) return { ok: true, el: hit[0], mode: 'text' };
      return { ok: false, why: 'notfound', tried: hit.length };
    }
    return { ok: false, why: 'notfound', tried: 0 };
  };

  /* ---------------- UI 骨架 ---------------- */
  function ensureUI() {
    if (el.dock) return;

    el.hl = h('div', { class: 'anno-hl' }, [h('i', { text: '' })]);

    el.pins = h('div', { class: 'anno-pins' });

    el.fabLabel = h('span', { text: '批注' });
    el.fab = h('button', { class: 'anno-fab', type: 'button', 'aria-pressed': 'false', title: '批注模式：点页面上的元素记问题' }, [
      h('span', { html: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' }),
      el.fabLabel,
      h('span', { class: 'anno-n', text: '' })
    ]);
    el.fab.addEventListener('click', function () { toggle(); });

    el.listBtn = h('button', { class: 'anno-listbtn', type: 'button', title: '打开批注清单' }, [
      h('span', { text: '清单' }),
      h('span', { class: 'n', text: '' })
    ]);
    el.listBtn.addEventListener('click', function () { openPanel(!st.panel); });

    el.dock = h('div', { class: 'anno-dock' }, [el.listBtn, el.fab]);

    el.panelCount = h('span', { class: 'cnt', text: '' });
    el.panelClose = h('button', { class: 'icon-btn', 'aria-label': '关闭批注清单', html: '✕' });
    el.panelClose.addEventListener('click', function () { openPanel(false); });
    el.panelList = h('div', { class: 'anno-list' });

    var pageBtn = h('button', { class: 'btn btn-sm', text: '＋ 整页意见' });
    pageBtn.addEventListener('click', function () { openPageEditor(); });
    var mdBtn = h('button', { class: 'btn btn-sm btn-primary', text: '导出 / 复制' });
    mdBtn.addEventListener('click', function () { showExport(); });
    var jsonBtn = h('button', { class: 'btn btn-sm', text: 'JSON' });
    jsonBtn.addEventListener('click', function () { exportJson(); });

    el.panel = h('aside', { class: 'anno-panel', role: 'dialog', 'aria-label': '批注清单' }, [
      h('div', { class: 'anno-ph' }, [h('b', { text: '批注' }), el.panelCount, el.panelClose]),
      h('div', { class: 'anno-tools' }, [pageBtn, mdBtn, jsonBtn]),
      el.panelList,
      h('div', { class: 'anno-tip', text: '批注模式下：Alt+点击 可批注侧栏导航 · Ctrl+点击 临时放行原动作（想看按钮本来会跳哪）' })
    ]);

    document.body.appendChild(el.hl);
    document.body.appendChild(el.pins);
    document.body.appendChild(el.dock);
    document.body.appendChild(el.panel);
  }

  /* ---------------- 高亮 ---------------- */
  function drawHl(node) {
    if (!node || !el.hl) { hideHl(); return; }
    var b = node.getBoundingClientRect();
    if (!b.width && !b.height) { hideHl(); return; }
    el.hl.classList.add('on');
    el.hl.style.transform = 'translate3d(' + Math.round(b.left) + 'px,' + Math.round(b.top) + 'px,0)';
    el.hl.style.width = Math.round(b.width) + 'px';
    el.hl.style.height = Math.round(b.height) + 'px';
    var label = node.tagName.toLowerCase() + (cleanCls(node).length ? '.' + cleanCls(node).join('.') : '');
    var tip = el.hl.firstChild;
    tip.textContent = label + (norm(node.textContent) ? ' · ' + U.short(norm(node.textContent), 22) : '');
  }
  function hideHl() { if (el.hl) el.hl.classList.remove('on'); }

  function pickBlock(node) {
    if (!node || node.nodeType !== 1) return null;
    if (node === document.body || node === document.documentElement) return null;
    var b = node.closest(BLOCK_SEL);
    return b || node;
  }

  /* ---------------- 角标 ---------------- */
  function makePin(n) {
    var pin = h('div', {
      class: 'anno-pin', text: String(n.seq), title: norm(n.note) || ('批注 #' + n.seq)
    });
    pin.style.transform = 'translate3d(-999px,-999px,0)';
    pin.addEventListener('click', function (e) {
      e.stopPropagation();
      openEditor({ note: n, el: null, x: e.clientX, y: e.clientY });
    });
    el.pins.appendChild(pin);
    pinNodes[n.id] = pin;
    return pin;
  }

  function layoutPins() {
    if (!el.pins) return;
    var page = pageKey();
    var drawerOpen = !!document.getElementById('drawerMask');
    var used = {}, alive = {};

    DB.notes.forEach(function (n) {
      var pin = pinNodes[n.id];
      if (n.kind === 'page' || n.pagePath !== page) { if (pin) pin.style.display = 'none'; return; }
      // 抽屉盖住页面时，页面上的角标不该浮到抽屉上面去
      if (n.container === '#view' && drawerOpen) { if (pin) pin.style.display = 'none'; return; }

      var r = A.resolve(n);
      if (!r.ok || !r.el) {
        if (pin) { pin.style.display = 'none'; pin.classList.add('lost'); }
        return;
      }
      if (!r.el.getClientRects().length) { if (pin) pin.style.display = 'none'; return; }
      if (!pin) pin = makePin(n);

      alive[n.id] = 1;
      var b = r.el.getBoundingClientRect();
      var x = Math.round(U.clamp(b.left - 10, 2, window.innerWidth - 26));
      var y0 = Math.round(U.clamp(b.top - 10, 2, window.innerHeight - 26));
      var k = x + ':' + y0;
      used[k] = (used[k] || 0) + 1;
      var y = y0 + (used[k] - 1) * 19;

      pin.style.display = '';
      pin.classList.remove('lost');
      pin.classList.toggle('done', n.status === 'done');
      pin.classList.toggle('drift', !!r.drift);
      pin.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    });

    // 已删除的批注：角标一起清掉
    Object.keys(pinNodes).forEach(function (id) {
      if (!alive[id]) {
        var still = DB.notes.some(function (n) { return n.id === id; });
        if (!still) { pinNodes[id].remove(); delete pinNodes[id]; }
      }
    });
  }
  var layoutSoon = U.raf(layoutPins);

  // 换页 / 抽屉开合都有 200ms 上下的过渡，过渡期间每帧重排才不会飘
  function burst(ms) {
    var end = Date.now() + (ms || 320);
    st.burstEnd = Math.max(st.burstEnd, end);
    (function tick() {
      layoutPins();
      if (Date.now() < end) requestAnimationFrame(tick);
    })();
  }

  /* ---------------- FAB / 模式 ---------------- */
  function syncDock() {
    if (!el.dock) return;
    var logged = !!App.state.user;
    el.dock.classList.toggle('hidden', !logged || st.panel);
    var openN = openNotes().length;
    el.fab.setAttribute('aria-pressed', st.on ? 'true' : 'false');
    el.fab.title = st.on ? '退出批注模式' : '批注模式：点页面上的元素记问题';
    // 文字跟着状态走，否则点了按钮页面只是光标变十字，用户会以为没生效
    if (el.fabLabel) el.fabLabel.textContent = st.on ? '退出批注' : '批注';
    var nb = el.fab.lastChild;
    nb.textContent = openN ? String(openN) : '';
    nb.style.display = openN ? '' : 'none';
    var lb = el.listBtn.lastChild;
    lb.textContent = openN ? String(openN) : '';
    lb.style.display = openN ? '' : 'none';
    el.listBtn.classList.toggle('hidden', !st.on && !openN);
  }

  function toggle(on) {
    st.on = typeof on === 'boolean' ? on : !st.on;
    document.body.classList.toggle('annotating', st.on);
    if (st.on) {
      // 下拉/用户菜单的"点一次即关"监听收不到被拦下的事件，不清会僵在屏幕上
      each(document.querySelectorAll('.pop-panel'), function (p) { p.remove(); });
      closeEditor();
      st.hover = null;
      burst(220);
      // 只提示第一次：之后用户已经知道怎么用了，每次弹会烦
      if (!st.guided) {
        st.guided = true;
        App.ui.toast('批注模式：点页面上有问题的那一块 → 写一句 → Ctrl+Enter 保存', '');
      }
    } else {
      hideHl();
      closeEditor();
      st.hover = null;
    }
    syncDock();
  }

  function openPanel(on) {
    st.panel = typeof on === 'boolean' ? on : !st.panel;
    el.panel.classList.toggle('on', st.panel);
    el.panel.setAttribute('aria-hidden', st.panel ? 'false' : 'true');
    document.body.classList.toggle('anno-panel-open', st.panel);
    if (st.panel) renderPanel();
    syncDock();
  }

  /* ---------------- 编辑器 ---------------- */
  function openPageEditor() {
    var rect = el.panel.getBoundingClientRect();
    openEditor({ kind: 'page', x: Math.max(20, rect.left - 360), y: 90 });
  }

  function openEditor(o) {
    closeEditor();
    var note = o.note || null;
    var ed = {
      kind: note ? note.kind : (o.kind || 'element'),
      note: note,
      el: note ? null : (o.el || null),
      tags: note ? (note.tags || []).slice() : []
    };

    var head, target;
    if (note) {
      head = '#' + note.seq + (note.kind === 'page' ? ' 整页意见' : ' 批注');
      target = note.kind === 'page'
        ? h('span', { class: 'snip', text: '整页' })
        : [h('span', { class: 'tgt', text: note.tag + (note.cls0 ? '.' + note.cls0 : '') }),
           h('span', { class: 'snip', text: U.short(note.text || '', 30) })];
    } else if (ed.kind === 'page') {
      head = '新增 整页意见';
      target = h('span', { class: 'snip', text: pageKey() });
    } else {
      head = '新增 批注';
      var node = ed.el;
      target = [h('span', { class: 'tgt', text: node.tagName.toLowerCase() + (cleanCls(node).length ? '.' + cleanCls(node)[0] : '') }),
                h('span', { class: 'snip', text: U.short(snippetOf(node), 30) })];
    }

    var ta = h('textarea', { placeholder: '哪里不对？期望是什么？（Ctrl+Enter 保存）' });
    ta.value = note ? note.note : '';

    var chips = h('div', { class: 'anno-tags' }, TAGS.map(function (t) {
      var c = h('button', { class: 'anno-chip' + (ed.tags.indexOf(t) >= 0 ? ' on' : ''), type: 'button', text: t });
      c.addEventListener('click', function () {
        var i = ed.tags.indexOf(t);
        if (i >= 0) ed.tags.splice(i, 1); else ed.tags.push(t);
        c.classList.toggle('on', ed.tags.indexOf(t) >= 0);
      });
      return c;
    }));

    var saveBtn = h('button', { class: 'btn btn-sm btn-primary', text: '保存' });
    saveBtn.addEventListener('click', commit);
    var cancelBtn = h('button', { class: 'btn btn-sm', text: '取消' });
    cancelBtn.addEventListener('click', function () { closeEditor(); });

    var foot = h('div', { class: 'anno-ef' }, [h('span', { class: 'hint', text: 'Ctrl+Enter 保存 · Esc 取消' })]);
    if (note) {
      var del = h('button', { class: 'btn btn-sm', text: '删除' });
      del.addEventListener('click', function () { removeNote(note); });
      foot.appendChild(del);
    }
    foot.appendChild(cancelBtn);
    foot.appendChild(saveBtn);

    var wrap = h('div', { class: 'anno-editor', role: 'dialog', 'aria-label': '批注编辑' }, [
      h('div', { class: 'anno-eh' }, [h('span', { text: head })].concat(target)),
      chips, ta, foot
    ]);

    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); closeEditor();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault(); commit();
      }
    });

    document.body.appendChild(wrap);
    // 先挂上去再量高度，否则越界翻转算不准
    var w = wrap.offsetWidth || 334, hh = wrap.offsetHeight || 240;
    var x = o.x == null ? window.innerWidth / 2 : o.x;
    var y = o.y == null ? 120 : o.y;
    var left = x + 14, top = y + 14;
    if (left + w > window.innerWidth - 10) left = Math.max(10, x - w - 14);
    if (top + hh > window.innerHeight - 10) top = Math.max(10, y - hh - 14);
    wrap.style.left = Math.round(left) + 'px';
    wrap.style.top = Math.round(top) + 'px';

    st.editor = { wrap: wrap, ta: ta, tags: ed.tags, note: note, kind: ed.kind, el: ed.el };
    st.focusBack = document.activeElement;
    setTimeout(function () {
      ta.focus();
      try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { }
    }, 0);
  }

  function closeEditor() {
    if (!st.editor) return;
    var back = st.focusBack;
    st.editor.wrap.remove();
    st.editor = null;
    st.focusBack = null;
    if (back && back.focus) { try { back.focus(); } catch (e) { } }
  }

  function buildNote(seq, ed, text) {
    var route = App.state.route || {};
    var node = ed.el;
    var rect = node ? node.getBoundingClientRect() : null;
    var container = '#view';
    if (node) {
      if (node.closest('#drawerMask')) container = '#drawerMask';
      else if (node.closest('#view')) container = '#view';
      else if (node.closest('#login')) container = '#login';
      else if (node.closest('#app')) container = '#app';
    }
    return {
      id: 'n' + seq, seq: seq, kind: ed.kind, container: container,
      pagePath: pageKey(), pageHash: location.hash || '#',
      routeName: route.name || '', params: route.params || {}, query: route.query || {},
      crumb: crumbText(),
      section: node ? sectionOf(node) : (function () {
        var t = document.querySelector('.page-head h1');
        return t ? norm(t.textContent) : '';
      })(),
      selector: node ? cssPath(node) : '',
      tag: node ? node.tagName.toLowerCase() : '',
      cls0: node ? (cleanCls(node)[0] || '') : '',
      classes: node ? cleanCls(node) : [],
      text: node ? snippetOf(node) : '',
      textKey: node ? snippetOf(node).slice(0, 24) : '',
      html: node ? htmlOf(node) : '',
      rect: rect ? { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) } : null,
      docY: rect ? Math.round(rect.top + window.pageYOffset) : 0,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      tags: ed.tags.slice(), note: text, status: 'open',
      created: Date.now(), updated: Date.now(), resolvedAt: null
    };
  }

  function commit() {
    var ed = st.editor;
    if (!ed) return;
    var text = String(ed.ta.value || '').replace(/^\s+|\s+$/g, '');
    if (!text) {
      App.ui.toast('先写一句问题描述', 'err');
      ed.ta.focus();
      return;
    }
    if (ed.note) {
      ed.note.note = text;
      ed.note.tags = ed.tags.slice();
      ed.note.updated = Date.now();
    } else {
      var seq = nextSeq();
      DB.notes.push(buildNote(seq, ed, text));
    }
    save();
    closeEditor();
    refresh();
    if (!ed.note) App.ui.toast('已记录 #' + DB.nextSeq, 'ok');
  }

  function removeNote(note) {
    App.ui.confirm('删除批注 #' + note.seq, '删除后不可恢复，编号也不会被复用。', '删除').then(function (ok) {
      if (!ok) return;
      DB.notes = DB.notes.filter(function (n) { return n.id !== note.id; });
      save();
      closeEditor();
      refresh();
      App.ui.toast('已删除 #' + note.seq, 'ok');
    });
  }

  function refresh() {
    layoutPins();
    syncDock();
    if (st.panel) renderPanel();
  }

  /* ---------------- 清单 ---------------- */
  function cardOf(n) {
    var r = A.resolve(n);
    var lost = !r.ok;
    var tags = (n.tags || []).map(function (t) { return h('span', { class: 'anno-tag', text: t }); });

    var cb = h('input', { type: 'checkbox' });
    cb.checked = n.status === 'done';
    cb.addEventListener('change', function () {
      n.status = cb.checked ? 'done' : 'open';
      n.resolvedAt = cb.checked ? Date.now() : null;
      n.updated = Date.now();
      save(); refresh();
    });

    var head = h('div', { class: 'anno-ch' }, [
      h('span', { class: 'anno-seq', text: '#' + n.seq })
    ].concat(tags).concat([
      n.kind === 'page' ? h('span', { class: 'anno-flag', text: '整页' }) : null,
      lost ? h('span', { class: 'anno-flag', text: '⚠ 定位失效' }) : null,
      r.ok && r.drift ? h('span', { class: 'anno-flag', text: '内容已变' }) : null,
      h('label', { class: 'ok' }, [cb, h('span', { text: '已解决' })])
    ]));

    var body = [h('div', { class: 'anno-txt', text: n.note })];

    var metaBits = [];
    if (n.section) metaBits.push(h('div', { text: '区域：' + n.section }));
    if (n.kind === 'element') {
      metaBits.push(h('div', {}, [h('span', { text: '选择器：' }), h('code', { text: n.selector })]));
      if (lost) metaBits.push(h('div', { text: '记录时的元素：' + n.tag + (n.cls0 ? '.' + n.cls0 : '') + ' · ' + U.short(n.text || '', 40) }));
    }
    body.push(h('div', { class: 'anno-meta' }, [h('div', { text: n.pageHash }), h('div', {}, metaBits)]));

    var act = h('div', { class: 'anno-act' });
    if (n.kind === 'element' && !lost) {
      var bLoc = h('button', { text: '定位' });
      bLoc.addEventListener('click', function () { gotoNote(n); });
      act.appendChild(bLoc);
    }
    var bEdit = h('button', { text: '编辑' });
    bEdit.addEventListener('click', function () { openEditor({ note: n, x: window.innerWidth - 380, y: 120 }); });
    var bDel = h('button', { class: 'danger', text: '删除' });
    bDel.addEventListener('click', function () { removeNote(n); });
    act.appendChild(bEdit);
    act.appendChild(bDel);
    body.push(act);

    return h('div', { class: 'anno-card' + (n.status === 'done' ? ' done' : '') + (lost ? ' lost' : '') }, [head].concat(body));
  }

  function renderPanel() {
    if (!el.panelList) return;
    var page = pageKey();
    var mine = DB.notes.filter(function (n) { return n.pagePath === page; })
      .sort(function (a, b) {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return a.seq - b.seq;
      });
    var others = DB.notes.filter(function (n) { return n.pagePath !== page; })
      .sort(function (a, b) { return a.seq - b.seq; });

    var openN = openNotes().length;
    el.panelCount.textContent = '本页 ' + mine.length + ' 条 · 未解决 ' + openN;

    App.dom.clear(el.panelList);

    if (!mine.length) {
      el.panelList.appendChild(h('div', { class: 'anno-empty' }, [
        h('div', { text: '这一页还没有批注' }),
        h('div', { text: '点右下角「批注」进入模式，然后点页面上有问题的那一块' })
      ]));
    } else {
      each(mine, function (n) { el.panelList.appendChild(cardOf(n)); });
    }

    if (others.length) {
      var box = h('div', {});
      var det = h('details', { class: 'anno-other' });
      det.appendChild(h('summary', { text: '其他页面 ' + others.length + ' 条' }));
      each(others, function (n) {
        var row = h('div', { class: 'row' }, [
          h('span', { class: 'anno-seq', text: '#' + n.seq }),
          h('span', { class: 'p', text: n.pagePath }),
          h('span', { class: 'muted', text: n.status === 'done' ? '已解决' : '未解决' })
        ]);
        var go = h('button', { class: 'btn btn-sm', text: '去' });
        go.addEventListener('click', function () { gotoNote(n); });
        row.appendChild(go);
        det.appendChild(row);
      });
      box.appendChild(det);
      el.panelList.appendChild(box);
    }

    if (DB.notes.length) {
      var foot = h('div', { class: 'anno-act', style: 'margin-top:14px' });
      var doneBtn = h('button', { text: '清空已解决' });
      doneBtn.addEventListener('click', function () {
        var doneN = DB.notes.filter(function (n) { return n.status === 'done'; }).length;
        if (!doneN) { App.ui.toast('没有已解决的条目', ''); return; }
        App.ui.confirm('清空已解决的批注', '将删除 ' + doneN + ' 条已标记为「已解决」的批注，编号不会被复用。', '清空').then(function (ok) {
          if (!ok) return;
          DB.notes = DB.notes.filter(function (n) { return n.status !== 'done'; });
          save(); refresh();
          App.ui.toast('已清空 ' + doneN + ' 条', 'ok');
        });
      });
      var exitBtn = h('button', { text: '退出批注模式' });
      exitBtn.addEventListener('click', function () { toggle(false); openPanel(false); });
      foot.appendChild(doneBtn);
      foot.appendChild(exitBtn);
      el.panelList.appendChild(foot);
    }
  }

  function gotoNote(n) {
    if (n.pagePath !== pageKey()) {
      location.hash = n.pageHash;
      setTimeout(function () { flashNote(n); }, 480);
    } else {
      flashNote(n);
    }
  }

  function flashNote(n) {
    var r = A.resolve(n);
    if (!r.ok || !r.el) { App.ui.toast('这条定位不到了，元素可能已被替换', 'err'); return; }
    try { r.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { r.el.scrollIntoView(); }
    var prev = r.el.style.boxShadow;
    r.el.style.boxShadow = '0 0 0 3px rgba(47,92,255,.55)';
    setTimeout(function () { r.el.style.boxShadow = prev; }, 1400);
  }

  /* ---------------- 拦截 ---------------- */
  function passThru(t, e) {
    if (!t || t.nodeType !== 1) t = t && t.parentElement;
    if (!t) return true;
    if (t.closest(UI_SEL)) return true;          // 自己的 UI 永远放行
    if (e.altKey) return false;                  // Alt = 强制批注（连导航项都能批注）
    if (e.ctrlKey || e.metaKey) return true;     // Ctrl/⌘ = 临时试一下原动作
    if (t.id === 'drawerMask') return true;      // 点遮罩空白处仍然能关抽屉
    if (t.closest(PASS_SEL)) return true;
    return false;
  }

  function onCaptureDown(e) {
    if (!st.on || e.button !== 0) return;
    if (passThru(e.target, e)) return;
    // 必须拦 mousedown：数量滑块的拖动不经过 click，不拦就会重渲染整页
    e.preventDefault();
    e.stopPropagation();
  }

  function onCaptureClick(e) {
    if (!st.on || e.button !== 0) return;
    var t = e.target;
    if (passThru(t, e)) return;
    e.preventDefault();
    e.stopPropagation();

    // 编辑器开着就点别处：有内容顺手存掉，没内容当放弃，然后接着记新的
    if (st.editor) {
      var v = String(st.editor.ta.value || '').replace(/^\s+|\s+$/g, '');
      if (v) commit(); else closeEditor();
    }
    var node = pickBlock(t);
    if (!node) { openPageEditor(); return; }
    openEditor({ el: node, x: e.clientX, y: e.clientY });
  }

  function onCaptureMove(e) {
    if (!st.on) return;
    var t = e.target;
    if (!t || t.nodeType !== 1) return;
    if (t.closest(UI_SEL)) { hideHl(); st.hover = null; return; }
    var node = pickBlock(t);
    if (node === st.hover) return;
    st.hover = node;
    drawHl(node);
  }

  function onCaptureKey(e) {
    if (!st.on) return;
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var t = e.target;
    if (t && t.closest && t.closest(UI_SEL)) return;      // 编辑器 / 清单里的按钮照常用
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    // 捕获阶段挡：能同时挡住 core.js 的 role=button 代理和图表/卡片自己的元素级 onkeydown
    e.preventDefault();
    e.stopPropagation();
  }

  function bindGlobal() {
    document.addEventListener('mousedown', onCaptureDown, true);
    document.addEventListener('click', onCaptureClick, true);
    document.addEventListener('mousemove', onCaptureMove, true);
    document.addEventListener('keydown', onCaptureKey, true);
    // scroll 不冒泡，但捕获阶段能拿到，覆盖 .table-wrap / .drawer-body / .pop-panel
    document.addEventListener('scroll', layoutSoon, { capture: true, passive: true });
    window.addEventListener('resize', layoutSoon);
    window.addEventListener('orientationchange', layoutSoon);
    document.addEventListener('transitionend', function (e) {
      var t = e.target;
      if (t && t.id === 'drawerMask') burst(260);
    }, true);
  }

  /* 换页 / 筛选 / 抽屉 / toast 都靠 body 的 childList 变更感知。
     不能只听 hashchange：R.setFilter 走 replaceState + 直接 render()，不产生 hashchange。 */
  function watch() {
    var onChange = U.debounce(function () {
      document.body.classList.toggle('has-drawer', !!document.getElementById('drawerMask'));
      // 换页会把元素换掉，编辑器还挂在旧元素上就没意义了（正在写的内容会丢，所以只在元素真没了时才关）
      if (st.editor && st.editor.el && !document.body.contains(st.editor.el)) closeEditor();
      syncDock();
      if (st.on) burst(340);
      if (st.panel) renderPanel();
    }, 40);
    st.mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var p = list[i].target;
        // 自己 UI 的增删不算「页面变了」，否则会自激
        if (p && p.closest && p.closest('.anno-pins,.anno-panel,.anno-editor,.anno-dock,.anno-hl')) continue;
        onChange();
        return;
      }
    });
    st.mo.observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- 导出 ---------------- */
  function download(name, text, mime) {
    var blob = new Blob(['\uFEFF' + text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function queryStr(q) {
    if (!q) return '';
    return Object.keys(q).filter(function (k) { return q[k] !== '' && q[k] != null; })
      .map(function (k) { return k + '=' + q[k]; }).join(' & ');
  }

  function bySeq(a, b) { return a.seq - b.seq; }

  A.buildMarkdown = function (notes) {
    var L = [];
    var now = Date.now();
    var openN = notes.filter(function (n) { return n.status === 'open'; }).length;
    var pages = {}, order = [];

    each(notes, function (n) {
      if (!pages[n.pagePath]) { pages[n.pagePath] = []; order.push(n.pagePath); }
      pages[n.pagePath].push(n);
    });
    order.sort(function (a, b) {
      var ma = Math.min.apply(null, pages[a].map(function (x) { return x.seq; }));
      var mb = Math.min.apply(null, pages[b].map(function (x) { return x.seq; }));
      return ma - mb;
    });

    L.push('# 页面批注导出 · ' + fmtTime(now));
    L.push('');
    L.push('- 条目：**' + notes.length + ' 条**（未解决 ' + openN + ' / 已解决 ' + (notes.length - openN) + '），覆盖 ' + order.length + ' 个页面');
    L.push('- 编号与页面上的角标一致，**永久不复用**；删掉的号会留空，方便对话里对着说');
    L.push('- 每条都给了「页面 hash / 路由名 / 区域标题 / 元素类名 / 文本片段」，选择器失效时按这几项能在源码里找回原位置');
    L.push('- 环境：岗位 ' + ((App.state.positions || []).length) + ' 条 · 视口 ' + window.innerWidth + '×' + window.innerHeight +
      ' · 账号 ' + (App.state.user ? App.state.user.username : '—'));
    L.push('');
    L.push('## 总表');
    L.push('');
    L.push('| # | 页面 | 类型 | 标签 | 状态 | 摘要 |');
    L.push('|---:|---|---|---|---|---|');
    notes.slice().sort(bySeq).forEach(function (n) {
      L.push('| ' + n.seq + ' | `' + (n.pageHash || '').replace(/\|/g, '\\|') + '` | ' +
        (n.kind === 'page' ? '整页' : '元素') + ' | ' + (n.tags.length ? n.tags.join(' / ') : '—') + ' | ' +
        (n.status === 'open' ? '未解决' : '已解决') + ' | ' + oneLine(n.note, 26) + ' |');
    });
    L.push('');
    L.push('---');
    L.push('');

    order.forEach(function (pp, pi) {
      var group = pages[pp].slice().sort(bySeq);
      var head = group[0];
      L.push('## 页面 ' + (pi + 1) + '/' + order.length + ' · `' + (head.pageHash || pp) + '`（' + group.length + ' 条）');
      L.push('');
      L.push('- 路由：`' + (head.routeName || '?') + '`' + (VIEW_FILE[head.routeName] ? ' → `' + VIEW_FILE[head.routeName] + '`' : ''));
      if (head.crumb) L.push('- 面包屑：' + head.crumb);
      var qs = queryStr(head.query);
      if (qs) L.push('- 筛选快照：`' + qs + '`');
      L.push('');

      group.forEach(function (n) {
        // 只有「当前就停在这个页面、容器也还在」时才做定位校验。
        // 跨页导出或抽屉已关时元素本来就不在 DOM 里，硬校验会产出一堆假的「失效」告警。
        var here = n.pagePath === pageKey();
        var boxOk = n.container === '#drawerMask' ? !!document.getElementById('drawerMask') : here;
        var checked = n.kind === 'element' && here && boxOk;
        var r = checked ? A.resolve(n) : { ok: true, mode: 'skip' };
        var lost = checked && !r.ok;
        L.push('### ' + n.seq + '. ' + oneLine(n.note, 36));
        L.push('');
        L.push('- **状态**：' + (n.status === 'open' ? '未解决' : '已解决（' + fmtTime(n.resolvedAt || n.updated) + '）'));
        L.push('- **标签**：' + (n.tags.length ? n.tags.join('、') : '—'));
        L.push('- **类型**：' + (n.kind === 'page' ? '整页意见（无具体元素）' : '元素批注'));
        L.push('- **容器**：`' + (n.container || '#view') + '`');
        if (n.section) L.push('- **区域**：`' + n.section + '`');
        if (n.kind === 'element') {
          var selState = lost ? '⚠ 当前页面定位不到'
            : (!checked ? '（导出时不在该页面 / 抽屉已关，未做定位校验）'
              : (r.mode === 'text' ? '（按文本兜底命中）' : ''));
          L.push('- **选择器**：' + selState);
          L.push('');
          L.push('```css');
          L.push(n.selector);
          L.push('```');
          L.push('');
          L.push('- **元素**：`' + n.tag + (n.classes && n.classes.length ? '.' + n.classes.join('.') : '') + '`');
          if (n.text) L.push('- **文本**：「' + n.text + '」');
          if (lost) {
            L.push('- **降级结果**：在 `' + (n.tag + (n.cls0 ? '.' + n.cls0 : '')) + '` 里按「' +
              (n.textKey || '') + '」匹配到 ' + (r.tried || 0) + ' 个，无法唯一确定');
            if (n.routeName && VIEW_FILE[n.routeName]) L.push('- **建议核对**：`' + VIEW_FILE[n.routeName] + '`');
          }
        }
        if (n.rect) {
          L.push('- **位置**：视口 x=' + n.rect.x + ' y=' + n.rect.y + ' w=' + n.rect.w + ' h=' + n.rect.h +
            '；距页面顶部 ' + n.docY + 'px；记录时视口 ' + n.viewport.w + '×' + n.viewport.h);
        }
        L.push('');
        L.push('**备注原文**：');
        L.push('');
        String(n.note).split(/\r?\n/).forEach(function (line) { L.push('> ' + line); });
        L.push('');
        L.push('<sub>创建 ' + fmtTime(n.created) + (n.updated !== n.created ? ' · 更新 ' + fmtTime(n.updated) : '') + '</sub>');
        L.push('');
      });

      L.push('---');
      L.push('');
    });

    L.push('共 ' + notes.length + ' 条 · 导出时间 ' + fmtTime(now) + ' · 由「岗位图谱」页面批注模块生成');
    L.push('');
    return L.join('\n');
  };

  function exportMd() {
    if (!DB.notes.length) { App.ui.toast('还没有批注', ''); return; }
    var md = A.buildMarkdown(DB.notes.slice());
    download('批注-' + fmtStamp(Date.now()) + '.md', md, 'text/markdown');
    App.ui.toast('已导出 ' + DB.notes.length + ' 条到下载目录', 'ok');
  }

  /* 导出弹窗：不把「下载文件」当成唯一出路。
     下载可能被浏览器策略拦掉（无用户手势、企业策略、file:// 限制），
     而复制一段文本在任何环境下都成立，贴进对话就能交给协作者。 */
  var expMask = null;
  function closeExport() {
    if (!expMask) return;
    var m = expMask;
    expMask = null;
    m.remove();
    document.removeEventListener('keydown', onExpKey, true);
  }
  function onExpKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    closeExport();
  }

  function showExport() {
    if (!DB.notes.length) { App.ui.toast('还没有批注，先记两条试试', ''); return; }
    closeExport();
    var md = A.buildMarkdown(DB.notes.slice());
    var ta = h('textarea', { class: 'anno-exp', spellcheck: 'false', readonly: 'readonly' });
    ta.value = md;

    var closeBtn = h('button', { class: 'btn btn-sm', text: '关闭' });
    closeBtn.addEventListener('click', closeExport);
    var dlBtn = h('button', { class: 'btn btn-sm', text: '下载 .md' });
    dlBtn.addEventListener('click', function () { exportMd(); });
    var cpBtn = h('button', { class: 'btn btn-sm btn-primary', text: '复制全文' });
    cpBtn.addEventListener('click', function () { copyText(md, '已复制，直接粘进对话就行'); });

    var modal = h('div', { class: 'modal anno-modal' }, [
      h('div', { class: 'modal-h', text: '导出批注 · ' + DB.notes.length + ' 条 / ' + md.split('\n').length + ' 行' }),
      h('div', { class: 'modal-b anno-expwrap' }, [
        ta,
        h('div', { class: 'anno-exphint', text: '按「复制全文」后直接粘进对话，我不需要文件；也可以「下载 .md」留档。' })
      ]),
      h('div', { class: 'modal-f' }, [closeBtn, dlBtn, cpBtn])
    ]);
    var mask = h('div', { class: 'modal-mask anno-mask', role: 'dialog', 'aria-label': '导出批注' }, [modal]);
    mask.addEventListener('click', function (e) { if (e.target === mask) closeExport(); });
    document.body.appendChild(mask);
    expMask = mask;
    document.addEventListener('keydown', onExpKey, true);
    // 同步聚焦并全选：放到 setTimeout 里容易被随后的事件抢走焦点，选中态就没了
    ta.focus();
    try { ta.select(); } catch (e) { }
    ta.scrollTop = 0;   // select() 会把滚动条带到末尾，这里拉回开头
  }

  function exportJson() {
    if (!DB.notes.length) { App.ui.toast('还没有批注', ''); return; }
    var obj = { v: 1, exportedAt: Date.now(), page: pageKey(), notes: DB.notes };
    download('批注-' + fmtStamp(Date.now()) + '.json', JSON.stringify(obj, null, 2), 'application/json');
    App.ui.toast('已导出 JSON', 'ok');
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) App.ui.toast(okMsg, 'ok');
      else App.ui.toast('浏览器不允许自动复制，可在弹窗里手动全选复制', 'err');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { App.ui.toast(okMsg, 'ok'); }, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------- 启动 ---------------- */
  A.init = function () {
    if (st.inited) return;
    st.inited = true;
    load();
    ensureUI();
    bindGlobal();
    watch();
    syncDock();
    document.body.classList.toggle('has-drawer', !!document.getElementById('drawerMask'));
    if (DB.notes.length) burst(300);
  };

  A.toggle = toggle;
  A.openPanel = openPanel;
  A.count = function () { return DB.notes.length; };
  A.openCount = function () { return openNotes().length; };
  A.notes = function () { return DB.notes; };
  A._cssPath = cssPath;

  // 本文件在 app.js 之后加载，所以这个回调排在 App.boot() + 首屏 render() 之后
  document.addEventListener('DOMContentLoaded', function () { A.init(); });
})();

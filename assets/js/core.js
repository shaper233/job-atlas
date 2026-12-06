/* ============================================================
   core.js —— 命名空间 / DOM / 存储 / 账号 / 路由
   约束：不使用 ES Module、fetch、Worker，保证 file:// 双击可跑
   ============================================================ */
window.App = window.App || {};
(function (App) {
  'use strict';

  /* ---------------- 工具 ---------------- */
  var U = App.utils = {
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    num: function (n) { return (n == null || isNaN(n)) ? '–' : Number(n).toLocaleString('zh-CN'); },
    pct: function (n, d) {
      if (d === 0 || d == null) return '0%';
      return (Math.round(n / d * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%';
    },
    one: function (n) { return Math.round(n * 10) / 10; },
    hash: function (str) {
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(36);
    },
    debounce: function (fn, ms) {
      var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); };
    },
    raf: function (fn) {
      var queued = false;
      return function () {
        var a = arguments, s = this;
        if (queued) return; queued = true;
        requestAnimationFrame(function () { queued = false; fn.apply(s, a); });
      };
    },
    clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); },
    uniq: function (arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); },
    slug: function (s) {
      var m = { 'Agent/智能体': 'agent', '多模态与生成式': 'multimodal', '大模型算法与训练': 'llm', 'AI Infra/推理编译': 'infra', '芯片/硬件/嵌入式': 'chip', '搜索推荐广告与决策': 'searchrec', 'AI 安全': 'security', '数据与大数据': 'data', '应用开发与平台工程': 'appdev', '技术服务/测试/运维': 'tech' };
      return m[s] || U.hash(s);
    },
    dirBySlug: function (slug) {
      var dirs = (App.state.dict && App.state.dict.directions) || [];
      for (var i = 0; i < dirs.length; i++) if (dirs[i].slug === slug) return dirs[i];
      return null;
    },
    short: function (s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; },
    date: function (ts) {
      if (!ts) return '—';
      var d = new Date(ts);
      if (isNaN(d)) return String(ts);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    },
    avatarHue: function (id) {
      var h = 0; for (var i = 0; i < String(id).length; i++) h = (h * 31 + String(id).charCodeAt(i)) % 360;
      return h;
    },
    /* 正则 → 人话：去掉 \b、括号、转义，把 | 拆成「/」。
       `\b(sql|mysql)\b` → `sql / mysql`，不懂正则也能看出这一行在匹配什么词。
       转完还剩 [ ] { } ? * 这类元字符，说明这条规则太绕（如 C++ 的字符类），
       硬翻只会更糊涂，直接退回能力名称本身。 */
    humanPattern: function (p, fallback) {
      if (!p) return fallback || '';
      var s = String(p)
        .replace(/\\b/g, '')
        .replace(/\(\?:/g, '(')
        .replace(/[()]/g, '')
        .replace(/\\s\*/g, ' ')
        .replace(/\\s\+/g, ' ')
        .replace(/\|/g, ' / ')
        .replace(/\\(.)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (!s || /[[\]{}?*^$]/.test(s)) return fallback || String(p);
      return s;
    }
  };

  /* ---------------- DOM ---------------- */
  var D = App.dom = {
    h: function (tag, attrs, kids) {
      var el = document.createElement(tag);
      if (attrs) for (var k in attrs) {
        if (k === 'class') el.className = attrs[k];
        else if (k === 'html') el.innerHTML = attrs[k];
        else if (k === 'text') el.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k]);
      }
      if (kids != null) (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c == null || c === false) return;
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
      return el;
    },
    svg: function (path, size, cls) {
      var ns = 'http://www.w3.org/2000/svg';
      var s = document.createElementNS(ns, 'svg');
      s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 16); s.setAttribute('height', size || 16);
      s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
      s.setAttribute('stroke-width', '1.7'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
      if (cls) s.setAttribute('class', cls);
      var p = document.createElementNS(ns, 'path'); p.setAttribute('d', path); s.appendChild(p);
      return s;
    },
    clear: function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  };

  /* div 做按钮时（role="button" + tabindex="0"）原生不会响应 Enter/Space，
     这里统一兜住，省得每个卡片都写一遍 onkeydown */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var el = e.target;
    if (!el || el.getAttribute('role') !== 'button') return;
    var tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return;
    if (typeof el.onclick !== 'function') return;
    e.preventDefault();   // Space 默认会滚动页面
    el.onclick(e);
  });

  /* ---------------- 存储（带配额降级） ---------------- */
  var S = App.storage = {
    P: 'jdas:v1:',
    ok: true,
    get: function (k, dflt) {
      try { var v = localStorage.getItem(S.P + k); return v ? JSON.parse(v) : dflt; }
      catch (e) { return dflt; }
    },
    set: function (k, v) {
      try { localStorage.setItem(S.P + k, JSON.stringify(v)); S.ok = true; return true; }
      catch (e) { S.ok = false; App.ui.toast('本地存储已满，改动仅在本页有效', 'err'); return false; }
    },
    del: function (k) { try { localStorage.removeItem(S.P + k); } catch (e) { } },
    size: function () {
      var n = 0; try { for (var i in localStorage) if (i.indexOf(S.P) === 0) n += (localStorage[i] || '').length; } catch (e) { }
      return Math.round(n / 1024);
    }
  };

  /* ---------------- 账号 ---------------- */
  var A = App.auth = {
    fnv: function (str) {
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16);
    },
    hash: function (pwd, salt) {
      var x = salt + '|' + pwd;
      for (var i = 0; i < 320; i++) x = A.fnv(x + salt);   // 原型阶段的轻量迭代，非生产级 KDF
      return x;
    },
    seed: function () {
      var users = S.get('users', null);
      if (users) return users;
      users = [
        { id: 'u-admin', username: 'admin', salt: 's1', pwd: A.hash('admin123', 's1'), role: 'admin',
          profile: { nickname: '阿澜', school: '某大学', major: '计算机技术', grade: '研二', targetDir: 'Agent/智能体', cities: ['杭州', '上海'], companies: ['阿里巴巴集团'], avatar: { type: 'letter', hue: 224 } },
          createdAt: Date.now() },
        { id: 'u-demo', username: 'user', salt: 's2', pwd: A.hash('user123', 's2'), role: 'user',
          profile: { nickname: '小舟', school: '某大学', major: '软件工程', grade: '研一', targetDir: '大模型算法与训练', cities: ['北京'], companies: [], avatar: { type: 'letter', hue: 268 } },
          createdAt: Date.now() }
      ];
      S.set('users', users);
      return users;
    },
    users: function () { return S.get('users', A.seed()); },
    save: function (users) { S.set('users', users); },
    find: function (name) {
      var list = A.users(), hit = null;
      list.forEach(function (u) { if (u.username === name) hit = u; });
      return hit;
    },
    login: function (name, pwd) {
      var u = A.find(String(name || '').trim());
      if (!u) return { err: '账号不存在' };
      if (u.pwd !== A.hash(pwd, u.salt)) return { err: '密码不正确' };
      S.set('session', u.id);
      u.lastLoginAt = Date.now(); A.save(A.users().map(function (x) { return x.id === u.id ? u : x; }));
      return { user: u };
    },
    register: function (name, pwd, role) {
      name = String(name || '').trim();
      if (name.length < 3) return { err: '账号至少 3 个字符' };
      if (String(pwd || '').length < 6) return { err: '密码至少 6 位' };
      if (A.find(name)) return { err: '该账号已被注册' };
      var salt = U.hash(name + Date.now());
      var u = { id: 'u-' + U.hash(name + salt), username: name, salt: salt, pwd: A.hash(pwd, salt), role: role || 'user',
        profile: { nickname: name, school: '', major: '', grade: '', targetDir: '', cities: [], companies: [], avatar: { type: 'letter', hue: U.avatarHue(name) } },
        createdAt: Date.now() };
      var list = A.users(); list.push(u); A.save(list);
      S.set('session', u.id);
      return { user: u };
    },
    current: function () {
      var id = S.get('session', null);
      if (!id) return null;
      var hit = null;
      A.users().forEach(function (u) { if (u.id === id) hit = u; });
      return hit;
    },
    // 必须同时清掉内存里的 user：否则跳 #/login 时 router 看到“已登录”又会弹回工作台
    logout: function () { S.del('session'); App.state.user = null; },
    updateProfile: function (patch) {
      var me = App.state.user; if (!me) return;
      me.profile = Object.assign({}, me.profile, patch);
      A.save(A.users().map(function (u) { return u.id === me.id ? me : u; }));
      App.state.user = me;
    },
    changePwd: function (oldPwd, newPwd) {
      var me = App.state.user;
      if (me.pwd !== A.hash(oldPwd, me.salt)) return { err: '原密码不正确' };
      if (String(newPwd).length < 6) return { err: '新密码至少 6 位' };
      me.pwd = A.hash(newPwd, me.salt);
      A.save(A.users().map(function (u) { return u.id === me.id ? me : u; }));
      return {};
    }
  };

  /* ---------------- UI 小件 ---------------- */
  var ui = App.ui = {};
  ui.toast = function (msg, kind) {
    var box = document.getElementById('toasts');
    if (!box) return;
    var t = D.h('div', { class: 'toast ' + (kind || ''), text: msg });
    box.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transform = 'translateY(-6px)'; t.style.transition = 'all .2s'; }, 2600);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2900);
    while (box.children.length > 3) box.removeChild(box.firstChild);
  };
  ui.confirm = function (title, body, okText) {
    return new Promise(function (resolve) {
      var mask = D.h('div', { class: 'modal-mask' });
      var ok = D.h('button', { class: 'btn btn-primary', text: okText || '确定' });
      var no = D.h('button', { class: 'btn', text: '取消' });
      var modal = D.h('div', { class: 'modal' }, [
        D.h('div', { class: 'modal-h', text: title }),
        D.h('div', { class: 'modal-b', text: body }),
        D.h('div', { class: 'modal-f' }, [no, ok])
      ]);
      mask.appendChild(modal);
      function close(v) { if (mask.parentNode) mask.parentNode.removeChild(mask); document.removeEventListener('keydown', esc); resolve(v); }
      function esc(e) { if (e.key === 'Escape') close(false); }
      no.onclick = function () { close(false); };
      ok.onclick = function () { close(true); };
      mask.onclick = function (e) { if (e.target === mask) close(false); };
      document.addEventListener('keydown', esc);
      document.body.appendChild(mask);
      ok.focus();
    });
  };
  ui.ring = function (pctVal, label, color) {
    var r = 40, c = 2 * Math.PI * r, off = c * (1 - U.clamp(pctVal / 100, 0, 1));
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', 96); svg.setAttribute('height', 96); svg.setAttribute('viewBox', '0 0 96 96');
    svg.innerHTML = '<circle cx="48" cy="48" r="' + r + '" fill="none" stroke="#eef1f6" stroke-width="10"></circle>' +
      '<circle cx="48" cy="48" r="' + r + '" fill="none" stroke="' + (color || '#b8531a') + '" stroke-width="10" stroke-linecap="round" ' +
      'stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '"></circle>';
    return D.h('div', { class: 'ring' }, [svg,
      D.h('div', { class: 'center' }, [D.h('b', { text: pctVal.toFixed(1) + '%' }), D.h('span', { text: label || '' })])]);
  };

  /* ---------------- 状态 ---------------- */
  App.state = {
    user: null,
    dict: null,
    positions: [],
    filter: { c: [], cap: 0, dirs: [], biz: [], locs: [], sort: 'count' },
    compiled: null,
    cache: {},
    route: null
  };

  /* ---------------- 路由 ---------------- */
  var R = App.router = {
    routes: [],
    def: function (path, name, opts) { R.routes.push({ path: path, name: name, opts: opts || {} }); },
    parse: function (hash) {
      var raw = String(hash || '').replace(/^#/, '') || '/dashboard';
      var qi = raw.indexOf('?'), q = {}, path = raw;
      if (qi >= 0) {
        path = raw.slice(0, qi);
        raw.slice(qi + 1).split('&').forEach(function (kv) {
          if (!kv) return;
          var i = kv.indexOf('='), k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i)), v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
          q[k] = v;
        });
      }
      var segs = path.split('/').filter(Boolean), best = null;
      R.routes.forEach(function (r) {
        var ps = r.path.split('/').filter(Boolean);
        if (ps.length !== segs.length) return;
        var params = {}, ok = true;
        for (var i = 0; i < ps.length; i++) {
          if (ps[i][0] === ':') params[ps[i].slice(1)] = decodeURIComponent(segs[i]);
          else if (ps[i] !== segs[i]) { ok = false; break; }
        }
        if (ok) best = { name: r.name, params: params, opts: r.opts, path: path };
      });
      if (!best) best = { name: 'notfound', params: {}, opts: {}, path: path };
      best.query = q;
      return best;
    },
    go: function (hash, replace) {
      if (replace) history.replaceState(null, '', hash);
      else location.hash = hash;
      if (replace) R.render();
    },
    buildQuery: function (extra) {
      var f = App.state.filter, parts = [];
      if (f.c.length) parts.push('c=' + encodeURIComponent(f.c.join(',')));
      if (f.cap) parts.push('cap=' + f.cap);
      if (f.dirs.length) parts.push('dirs=' + encodeURIComponent(f.dirs.join(',')));
      if (f.biz.length) parts.push('biz=' + encodeURIComponent(f.biz.join(',')));
      if (f.locs.length) parts.push('locs=' + encodeURIComponent(f.locs.join(',')));
      if (f.sort && f.sort !== 'count') parts.push('sort=' + f.sort);
      if (extra) for (var k in extra) {
        if (extra[k] == null || extra[k] === '') continue;   // 别把 undefined 编码进 URL
        parts.push(k + '=' + encodeURIComponent(extra[k]));
      }
      // 自动保留来源：切排序 / 切 tab 时若把 from 冲掉，返回按钮就回不到来处了
      var curFrom = App.state.route && App.state.route.query && App.state.route.query.from;
      if (curFrom && !(extra && 'from' in extra)) parts.push('from=' + encodeURIComponent(curFrom));
      return parts.length ? '?' + parts.join('&') : '';
    },
    setFilter: function (patch, keepPath) {
      Object.assign(App.state.filter, patch);
      var base = keepPath || (location.hash.replace(/\?.*$/, '') || '#/dashboard');
      history.replaceState(null, '', base + R.buildQuery());
      R.render();
    },
    syncFilterFromUrl: function (q) {
      var f = App.state.filter = { c: [], cap: 0, dirs: [], biz: [], locs: [], sort: 'count' };
      if (q.c) f.c = q.c.split(',');
      if (q.cap) f.cap = parseInt(q.cap, 10) || 0;
      if (q.dirs) f.dirs = q.dirs.split(',');
      if (q.biz) f.biz = q.biz.split(',');
      if (q.locs) f.locs = q.locs.split(',');
      if (q.sort) f.sort = q.sort;
    },
    render: function () {
      var prevPath = App.state.route ? App.state.route.path : null;
      var route = R.parse(location.hash);
      App.state.route = route;
      if (route.name === 'login') {
        if (App.state.user) { R.go('#/dashboard', true); return; }
      } else if (!App.state.user) {
        history.replaceState(null, '', '#/login?next=' + encodeURIComponent(location.hash || '#/dashboard'));
        route = R.parse('#/login');
        App.state.route = route;
      } else if (route.opts.admin && App.state.user.role !== 'admin') {
        App.views.forbidden(document.getElementById('app'));
        return;
      }
      R.syncFilterFromUrl(route.query);
      var fn = App.views[route.name];
      if (route.name === 'login') {
        document.getElementById('app').classList.add('hidden');
        document.getElementById('login').classList.remove('hidden');
        App.views.login(document.getElementById('login'), route);
        return;
      }
      document.getElementById('login').classList.add('hidden');
      document.getElementById('app').classList.remove('hidden');
      App.parts.shell(document.getElementById('app'));
      var view = document.getElementById('view');
      D.clear(view);
      if (fn) fn(view, route); else App.views.notfound(view);
      if (route.params.pid) setTimeout(function () { App.views.drawer.open(route.params.pid, route); }, 60);
      // 只有真正换页才回到顶部。同页改筛选（setFilter 走 replaceState + render）保持滚动位置，
      // 否则用户在页面下方调筛选，一勾就被弹回顶部，会以为筛选没生效。
      if (prevPath !== route.path) {
        window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
      }
    }
  };

  window.addEventListener('hashchange', function () { R.render(); });
})(window.App);

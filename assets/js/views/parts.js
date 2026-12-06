/* ============================================================
   parts.js —— 应用外壳、筛选条、通用小件
   ============================================================ */
window.App = window.App || {};
App.views = App.views || {};
(function (App) {
  'use strict';
  var h = App.dom.h, U = App.utils, R = App.router, P = App.parts = {};

  var ICONS = {
    dash: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z',
    dist: 'M4 19V9m5 10V5m5 14v-7m5 7V8',
    cap: 'M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5',
    portrait: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0',
    compare: 'M9 4 4 9l5 5M4 9h11a5 5 0 0 1 0 10h-3',
    data: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    dict: 'M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5Zm4 3h7M8 12h9',
    me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0',
    debug: 'M8 6h8M6 10h12M6 14h12M9 18h6'
  };

  /* ---------------- 外壳 ---------------- */
  P.shell = function (root) {
    if (document.getElementById('view')) { P.paintNav(); P.paintTop(); return; }
    var nav = h('nav', { class: 'side-nav' });
    var side = h('aside', { class: 'side', id: 'side' }, [
      h('div', { class: 'side-top' }, [
        h('div', { class: 'brand-mark', html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 18V7m5 11V4m5 14v-8m5 8V9"/></svg>' }),
        h('div', { class: 'brand-name' }, ['岗位图谱', h('span', { text: 'JOB DEMAND ATLAS' })])
      ]),
      nav,
      h('div', { class: 'side-foot' }, [
        h('div', { class: 'user-mini', id: 'userMini', tabindex: '0', role: 'button' }, [
          P.avatar(30),
          h('div', { class: 'meta' }, [h('b', { text: (App.state.user.profile.nickname || App.state.user.username) }), h('span', { text: App.state.user.role === 'admin' ? '管理员' : '普通用户' })])
        ])
      ])
    ]);
    var main = h('div', { class: 'main' }, [
      h('header', { class: 'top' }, [
        h('button', { class: 'hamburger', id: 'hamburger', 'aria-label': '打开导航', html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>' }),
        h('div', { class: 'crumb', id: 'crumb' }),
        h('div', { class: 'spacer' }),
        h('div', { class: 'top-actions' }, [
          h('span', { class: 'chip-data', id: 'dataChip' }),
          h('span', { class: 'chip-role ' + (App.state.user.role === 'admin' ? '' : 'user'), id: 'roleChip', text: App.state.user.role === 'admin' ? '管理员' : '普通用户' }),
          h('div', { class: 'user-mini', id: 'topUser', tabindex: '0', role: 'button' }, [P.avatar(28)])
        ])
      ]),
      h('div', { class: 'page', id: 'view' })
    ]);
    root.appendChild(h('div', { class: 'app' }, [side, main]));
    P.paintNav(); P.paintTop();

    document.getElementById('hamburger').onclick = function () { P.toggleSide(); };
    var menu = function (e) {
      e.stopPropagation();
      P.userMenu(e.currentTarget);
    };
    document.getElementById('topUser').onclick = menu;
    document.getElementById('userMini').onclick = menu;
  };

  /* 手机端侧栏是抽屉：900px 以下侧栏 z-index 40 高于顶栏 30，
     拉开后会盖住汉堡按钮本身，没有遮罩的话用户根本关不掉。 */
  P.closeSide = function () {
    var side = document.getElementById('side');
    if (side) side.classList.remove('open');
    var mask = document.getElementById('sideMask');
    if (mask) mask.remove();
    if (P._sideEsc) { document.removeEventListener('keydown', P._sideEsc); P._sideEsc = null; }
  };

  P.toggleSide = function () {
    var side = document.getElementById('side');
    if (!side) return;
    if (side.classList.contains('open')) { P.closeSide(); return; }
    side.classList.add('open');
    var mask = h('div', { class: 'side-mask', id: 'sideMask', 'aria-hidden': 'true' });
    mask.onclick = P.closeSide;
    document.body.appendChild(mask);
    P._sideEsc = function (e) { if (e.key === 'Escape') P.closeSide(); };
    document.addEventListener('keydown', P._sideEsc);
  };

  // 窗口拉宽过断点后抽屉语义就没了，别让遮罩留在屏幕上盖住整页
  window.addEventListener('resize', function () {
    if (window.innerWidth > 900 && document.getElementById('sideMask')) P.closeSide();
  });

  P.paintNav = function () {
    var nav = document.querySelector('.side-nav');
    if (!nav) return;
    var path = (location.hash || '#/dashboard').replace(/\?.*$/, '');
    var admin = App.state.user.role === 'admin';
    var items = [
      { g: '概览' },
      { k: 'dash', t: '工作台', href: '#/dashboard' },
      { g: '可视化分析' },
      { k: 'dist', t: '方向分布', href: '#/analysis/distribution', match: '/analysis/distribution' },
      { k: 'cap', t: '通用能力', href: '#/analysis/capability', match: '/analysis/capability' },
      { k: 'portrait', t: '逐方向画像', href: '#/analysis/portrait', match: '/analysis/portrait' },
      { k: 'compare', t: '公司对比', href: '#/analysis/compare' },
      { g: '数据与规则' },
      { k: 'data', t: '数据集管理', href: '#/data' },
      { k: 'dict', t: '词典与规则', href: '#/dict', admin: true, badge: App.state.aiPending ? String(App.state.aiPending) : '' },
      { g: '账号' },
      { k: 'me', t: '我的', href: '#/me' }
    ];
    App.dom.clear(nav);
    items.forEach(function (it) {
      if (it.g) { nav.appendChild(h('div', { class: 'nav-group', text: it.g })); return; }
      if (it.admin && !admin) return;
      var on = it.match ? path.indexOf(it.match) === 0 : path === it.href.replace('#', '');
      var el = h('a', { class: 'nav-item' + (on ? ' on' : ''), href: it.href }, [
        App.dom.svg(ICONS[it.k], 16),
        h('span', { text: it.t }),
        it.badge ? h('span', { class: 'badge', text: it.badge }) : null
      ]);
      el.onclick = function () { P.closeSide(); };
      nav.appendChild(el);
    });
  };

  P.paintTop = function () {
    var chip = document.getElementById('dataChip');
    if (chip) {
      var sel = App.data.selectedDatasets();
      App.dom.clear(chip);
      chip.appendChild(h('i'));
      chip.appendChild(document.createTextNode('观测中 ' + sel.length + ' 个数据集'));
    }
  };

  P.avatar = function (size) {
    var me = App.state.user;
    var ch = (me.profile.nickname || me.username || '?').slice(0, 1);
    var hue = (me.profile.avatar && me.profile.avatar.hue) || U.avatarHue(me.username);
    return h('div', {
      class: 'avatar', style: 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .42) + 'px;background:linear-gradient(140deg,hsl(' + hue + ',72%,58%),hsl(' + ((hue + 34) % 360) + ',70%,48%))',
      text: ch
    });
  };

  P.userMenu = function (anchor) {
    var old = document.getElementById('userPop');
    if (old) { old.remove(); return; }
    var pop = h('div', { class: 'pop-panel', id: 'userPop', style: 'right:26px;left:auto;top:56px;position:fixed;min-width:200px' }, [
      h('div', { style: 'padding:8px 10px;border-bottom:1px solid var(--line-2);margin-bottom:6px' }, [
        h('b', { style: 'font-size:12.5px', text: App.state.user.profile.nickname || App.state.user.username }),
        h('div', { style: 'font-size:11px;color:var(--muted)', text: '@' + App.state.user.username + ' · ' + (App.state.user.role === 'admin' ? '管理员' : '普通用户') })
      ]),
      h('div', { class: 'pop-opt', onclick: function () { location.hash = '#/me'; } }, ['个人信息']),
      h('div', { class: 'pop-opt', onclick: function () { location.hash = '#/data'; } }, ['数据集管理']),
      h('div', { class: 'pop-opt', style: 'color:var(--red)', onclick: function () { App.auth.logout(); location.hash = '#/login'; } }, ['退出登录'])
    ]);
    document.body.appendChild(pop);
    setTimeout(function () {
      document.addEventListener('click', function close() { pop.remove(); document.removeEventListener('click', close); });
    }, 0);
  };

  /* ---------------- 页头 / 面包屑 ---------------- */
  P.crumbs = function (items) {
    var box = document.getElementById('crumb');
    if (!box) return;
    App.dom.clear(box);
    items.forEach(function (it, i) {
      if (i) box.appendChild(h('span', { class: 'sep', text: '/' }));
      if (it.href && i < items.length - 1) box.appendChild(h('a', { href: it.href, text: it.t }));
      else box.appendChild(h('b', { text: it.t }));
    });
  };

  /* opts.tip：把页面描述收进标题的浮动解释（光标停在标题上才展开）。
     一整段「这页是干什么的」常驻在标题下面，会把人劝退，也把首屏挤满。 */
  P.pageHead = function (title, desc, right, opts) {
    var tip = opts && opts.tip;
    var titleNode = tip ? h('h1', {}, [P.term(title, tip)]) : h('h1', { text: title });
    return h('div', { class: 'page-head' }, [
      h('div', {}, [titleNode, (!tip && desc) ? h('div', { class: 'desc', text: desc }) : null]),
      right ? h('div', { class: 'right' }, right) : null
    ]);
  };

  /* 一行纯文字提示：用来替掉「点这里跳走」的按钮（用户不想在二级页之间来回跳） */
  P.hint = function (text) {
    return h('div', { class: 'hint-line', text: text });
  };

  /* 掌握程度小签：强（精通/熟练）实心、实践类赭色描边、其余灰描边。
     全站只用这三种分量，不按 8 个程度各配一色 —— 颜色一多就没人看了。 */
  var LV_TONE = {
    '精通': 'strong', '熟练': 'strong',
    '熟悉': 'mid', '掌握': 'mid',
    '有实践': 'exp',
    '理解': 'weak', '了解': 'weak', '加分': 'weak'
  };
  P.levelTag = function (lv, extra) {
    if (!lv) return null;
    return h('span', { class: 'lv-tag lv-' + (LV_TONE[lv] || 'weak'), title: '这项要求的掌握程度：' + lv, text: extra ? lv + ' ' + extra : lv });
  };
  P.LV_TONE = LV_TONE;

  /* ---------- 返回 ---------- */

  // 当前页的完整 hash（含筛选参数），下钻时带进 ?from=，返回时连筛选一起还原
  P.here = function () {
    return (location.hash || '#/dashboard').replace(/^#/, '');
  };

  /* 路径 → 人话，用于「← 返回 Agent/智能体」。
     以前一律写"返回方向分布"，用户看不出会回到刚才那一页。 */
  P.navLabel = function (path) {
    var rawPath = String(path || '');
    path = rawPath.split('?')[0];
    var dirs = (App.state.dict && App.state.dict.directions) || [];
    function bySlug(slug) {
      var d = dirs.filter(function (x) { return x.slug === slug; })[0];
      return d ? d.name : null;
    }
    var m;
    if ((m = path.match(/^\/analysis\/distribution\/d\/([^/]+)/))) return bySlug(m[1]) || '岗位方向分布';
    if ((m = path.match(/^\/analysis\/portrait\/d\/([^/]+)/))) {
      var n = bySlug(m[1]);
      return n ? n + ' 的能力画像' : '逐方向能力画像';
    }
    if ((m = path.match(/^\/analysis\/capability\/g\/([^/]+)/))) return decodeURIComponent(m[1]);
    var map = {
      '/analysis/distribution': '岗位方向分布',
      '/analysis/capability': '各岗位通用能力',
      '/analysis/portrait': '逐方向能力画像',
      '/analysis/compare': '公司对比',
      '/dashboard': '工作台',
      '/dict': '词典与规则',
      '/data': '数据集管理',
      '/me': '我的'
    };
    var base = map[path] || null;
    // 「返回 词典与规则 · AI 建议」比笼统一句「返回 词典与规则」更能让人确认回去看到哪一屏：
    // 词典页三个 tab 长得完全不同，只说页面名用户还是不知道自己会落在哪。
    var tm = path === '/dict' ? rawPath.match(/[?&]tab=(req|rule|ai|tester)/) : null;
    if (base && tm) base += ' · ' + { req: '能力词典', rule: '方向规则', ai: 'AI 建议', tester: '试一试' }[tm[1]];
    return base;
  };

  /* 二级页统一的返回按钮：优先回到「从哪来的」，没有记录才回逻辑父级。
     之前硬编码父级，从方向详情点进能力详情再返回，会被扔回能力榜单（要重走一遍）。
     直接改 hash 而不是 history.back()：目标路径是明确的，不依赖历史栈（从收藏直接打开也能用）。 */
  P.backBtn = function (route, fallback) {
    var from = route && route.query && route.query.from ? decodeURIComponent(route.query.from) : '';
    var target = from && from.charAt(0) === '/' ? from : fallback;
    var label = P.navLabel(target) || '上一页';
    var btn = h('button', { class: 'back-btn', type: 'button', title: '回到「' + label + '」' }, [
      h('span', { class: 'ico', html: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>' }),
      h('span', { text: '返回 ' + label })
    ]);
    btn.onclick = function () { location.hash = '#' + target; };
    return btn;
  };

  P.notice = function (kind, html) {
    return h('div', { class: 'notice ' + kind, html: html });
  };

  /* 术语：光标停上去才解释。
     「盲区池」「闭环」这类内部黑话直接摆在界面上，新用户看不懂又不占地方解释。 */
  P.term = function (text, tip) {
    return h('span', { class: 'term', 'data-tip': tip || '', text: text });
  };

  P.empty = function (title, desc, actionText, onAction) {
    return h('div', { class: 'empty' }, [
      h('div', { html: '<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#c3cbd8" stroke-width="1.3"><path d="M4 19V9m5 10V6m5 13v-8m5 8V4"/><path d="M3 20h18" stroke-dasharray="2 3"/></svg>' }),
      h('h4', { text: title }),
      h('p', { text: desc }),
      actionText ? h('button', { class: 'btn btn-sm', onclick: onAction, text: actionText }) : null
    ]);
  };

  /* ---------------- 多选下拉 ---------------- */
  /* 多选下拉。面板挂 body 而不是 wrap 里 —— 勾选会触发 setFilter → 整页重建，
     面板若挂在筛选条里会被一起销毁，用户勾第一下就"消失"，看起来像选不了。
     key 用来实时读 App.state.filter，避免闭包里的旧数组和真实状态脱节。 */
  P.multiPop = function (label, options, key, onChange) {
    var panel = null;
    var btn = h('button', { class: 'pop-btn' }, [h('span', { text: label }), h('span', { class: 'caret', text: '▼' })]);
    var wrap = h('div', { class: 'pop-wrap' }, [btn]);
    wrap.setAttribute('data-k', key);

    function cur() { return (App.state.filter[key] || []).slice(); }

    function paintBtn() {
      var n = cur().length;
      btn.className = 'pop-btn' + (n ? ' active' : '');
      btn.firstChild.textContent = n ? label + ' · ' + n : label;
    }

    /* 定位基准不能缓存 btn：勾选会重建筛选条，旧 btn 已 detach，
       getBoundingClientRect() 全归零，面板就会被摆到左上角。每次现查。 */
    function anchor() {
      return document.querySelector('.pop-wrap[data-k="' + key + '"] .pop-btn') || btn;
    }

    function place() {
      if (!panel) return;
      var a = anchor();
      var r = a.getBoundingClientRect();
      if (!r.width && !r.height) { close(); return; }   // 筛选条已不在（换页了）
      var w = panel.offsetWidth || 260;
      var hh = panel.offsetHeight || 0;
      var left = Math.max(8, Math.min(r.left, window.innerWidth - w - 10));
      // 下方空间不够就翻到按钮上方，避免面板被视口截断
      var top = r.bottom + 8;
      if (top + hh > window.innerHeight - 8 && r.top - hh - 8 > 8) top = r.top - hh - 8;
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
    }

    function syncChecks() {
      if (!panel || !panel.isConnected) return;
      var c = cur();
      Array.prototype.forEach.call(panel.querySelectorAll('input[data-v]'), function (cb) {
        cb.checked = c.indexOf(cb.getAttribute('data-v')) >= 0;
      });
      paintBtn();
    }

    function toggle(v, on) {
      var next = cur();
      if (on) { if (next.indexOf(v) < 0) next.push(v); }
      else next = next.filter(function (x) { return x !== v; });
      onChange(next);
      // onChange 内部是同步 render，面板已在 body 上不受影响，这里只需要把勾选态对上
      syncChecks();
    }

    function close() {
      if (!panel) return;
      panel.remove();
      panel = null;
      document.removeEventListener('click', onDocClick, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    }

    function onDocClick(e) {
      if (!panel) return;
      if (panel.contains(e.target) || wrap.contains(e.target)) return;
      close();
    }
    var onScroll = U.raf(function () { if (panel) place(); });

    function open() {
      if (panel) { close(); return; }
      panel = h('div', { class: 'pop-panel tmp' });
      // 面板内点击不往外冒泡，否则会被下面的"点外面就关"立即收掉
      panel.addEventListener('click', function (e) { e.stopPropagation(); });

      if (!options.length) panel.appendChild(h('div', { class: 'pop-opt', style: 'color:var(--muted)', text: '暂无可选项' }));
      options.forEach(function (o) {
        var cb = h('input', { type: 'checkbox' });
        cb.setAttribute('data-v', o.value);
        cb.checked = cur().indexOf(o.value) >= 0;
        cb.onchange = function () { toggle(o.value, cb.checked); };
        panel.appendChild(h('label', { class: 'pop-opt' }, [
          cb, h('span', { text: o.label }), o.count != null ? h('span', { class: 'cnt num', text: o.count }) : null
        ]));
      });
      panel.appendChild(h('div', { class: 'pop-foot' }, [
        h('button', { class: 'btn btn-sm btn-ghost', text: '清空', onclick: function () { onChange([]); close(); } }),
        h('button', { class: 'btn btn-sm', text: '完成', onclick: function () { close(); } })
      ]));

      document.body.appendChild(panel);
      place();
      paintBtn();
      // 捕获阶段监听：图表/卡片自己的 click 拦不住它，点哪都能关
      setTimeout(function () {
        document.addEventListener('click', onDocClick, true);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onScroll);
      }, 0);
    }

    btn.onclick = function (e) { e.stopPropagation(); open(); };
    paintBtn();
    return wrap;
  };

  /* ---------------- 筛选条 ---------------- */
  P.filterBar = function (agg) {
    var f = App.state.filter, cos = App.data.companies();
    var maxCap = 0;
    cos.forEach(function (c) { maxCap = Math.max(maxCap, App.data.positionsOfCompany(c.id).length); });

    var companyOpts = cos.map(function (c) {
      return { value: c.id, label: c.name + (c.kind === 'synthetic' ? ' · 示例' : ''), count: App.data.positionsOfCompany(c.id).length };
    });
    var dirOpts = App.state.dict.directions.map(function (d) {
      return { value: d.name, label: d.name, count: agg.dirs.filter(function (x) { return x.dir === d.name; })[0] ? agg.dirs.filter(function (x) { return x.dir === d.name; })[0].n : 0 };
    }).filter(function (o) { return o.count > 0; });
    var bizMap = {};
    App.data.allPositions().forEach(function (p) {
      if (f.c.length && f.c.indexOf(p.companyId) < 0) return;
      (p.biz || []).forEach(function (b) { bizMap[b] = (bizMap[b] || 0) + 1; });
    });
    var bizOpts = Object.keys(bizMap).sort(function (a, b) { return bizMap[b] - bizMap[a]; }).map(function (b) { return { value: b, label: b, count: bizMap[b] }; });
    var locMap = {};
    App.data.allPositions().forEach(function (p) {
      if (f.c.length && f.c.indexOf(p.companyId) < 0) return;
      (p.loc || []).forEach(function (l) { locMap[l] = (locMap[l] || 0) + 1; });
    });
    var locOpts = Object.keys(locMap).sort(function (a, b) { return locMap[b] - locMap[a]; }).map(function (l) { return { value: l, label: l, count: locMap[l] }; });

    var capLabel = f.cap ? '每公司前 ' + f.cap + ' 条' : '不限数量';
    var range = h('input', { type: 'range', min: 10, max: Math.max(30, maxCap), step: 10, value: f.cap || Math.max(30, maxCap), 'aria-label': '岗位数量上限' });
    var capText = h('span', { style: 'font-size:11.5px;color:var(--muted);min-width:86px', text: capLabel });
    var onRange = U.raf(function () {
      var v = parseInt(range.value, 10);
      var val = v >= Math.max(30, maxCap) ? 0 : v;
      capText.textContent = val ? '每公司前 ' + val + ' 条' : '不限数量';
      R.setFilter({ cap: val });
    });
    range.addEventListener('input', onRange);

    var bar = h('div', { class: 'filterbar' }, [
      h('span', { class: 'fb-label', text: '观测范围' }),
      P.multiPop('公司', companyOpts, 'c', function (v) { R.setFilter({ c: v, biz: [], locs: [] }); }),
      P.multiPop('方向', dirOpts, 'dirs', function (v) { R.setFilter({ dirs: v }); }),
      P.multiPop('事业部', bizOpts, 'biz', function (v) { R.setFilter({ biz: v }); }),
      P.multiPop('城市', locOpts, 'locs', function (v) { R.setFilter({ locs: v }); }),
      h('span', { class: 'fb-sep hide-sm' }),
      h('div', { class: 'cap-range' }, [h('span', { class: 'fb-label', text: '数量' }), range, capText]),
      h('div', { class: 'fb-count' }, [
        h('span', { text: '当前观测' }),
        h('b', { class: 'num', text: U.num(agg.total) }),
        h('em', { class: 'num', text: '/ ' + U.num(agg.universe) + ' 个岗位' }),
        (f.c.length || f.cap || f.dirs.length || f.biz.length || f.locs.length) ?
          h('button', { class: 'btn btn-sm btn-ghost', text: '重置', onclick: function () { R.setFilter({ c: [], cap: 0, dirs: [], biz: [], locs: [] }); } }) : null
      ])
    ]);
    return bar;
  };

  /* ---------------- 岗位小卡 ---------------- */
  P.posCard = function (p) {
    var co = App.data.companyById(p.companyId);
    return h('div', { class: 'pos-card', tabindex: '0', role: 'button', onclick: function () { App.views.drawer.open(p.id); } , onkeydown: function (e) { if (e.key === 'Enter') App.views.drawer.open(p.id); } }, [
      h('b', { text: p.name }),
      h('div', { class: 'row' }, [
        P.dirChip(p.dir),
        p.synthetic ? h('span', { class: 'chip chip-demo', text: '示例' }) : null,
        h('span', { class: 'hits num', text: '命中 ' + p.hitCount + ' 项' })
      ])
    ]);
  };

  P.dirChip = function (dir) {
    var d = App.state.dict.directions.filter(function (x) { return x.name === dir; })[0];
    return h('span', { class: 'chip line' }, [
      h('i', { class: 'dot', style: 'background:' + (d ? d.color : '#9c9284') }),
      h('span', { text: dir })
    ]);
  };

  P.demoTag = function () {
    return h('span', { class: 'chip chip-demo', text: '示例数据' });
  };

  /* ---------------- 表格 ---------------- */
  P.table = function (cols, rows, opts) {
    opts = opts || {};
    var thead = h('thead', {}, [h('tr', {}, cols.map(function (c) {
      return h('th', { style: c.w ? 'width:' + c.w : null, class: c.cls || '', text: c.t });
    }))]);
    var tbody = h('tbody', {});
    if (!rows.length) {
      tbody.appendChild(h('tr', {}, [h('td', { colspan: cols.length, style: 'padding:0' }, [P.empty(opts.emptyTitle || '没有数据', opts.emptyDesc || '换个筛选条件试试')])]));
    }
    rows.forEach(function (r) {
      var tr = h('tr', { class: opts.onRow ? 'clickable' : '' });
      cols.forEach(function (c) {
        var td = h('td', { class: c.cls || '' });
        var v = c.render ? c.render(r) : r[c.k];
        if (v == null) v = '—';
        if (typeof v === 'string') td.textContent = v; else td.appendChild(v);
        tr.appendChild(td);
      });
      if (opts.onRow) { tr.onclick = function () { opts.onRow(r); }; }
      tbody.appendChild(tr);
    });
    return h('div', { class: 'table-wrap' + (opts.scroll ? ' tbl-scroll' : '') }, [h('table', { class: 'tbl' }, [thead, tbody])]);
  };
})(window.App);

/* ============================================================
   app.js —— 启动、数据层、路由注册
   ============================================================ */
(function (App) {
  'use strict';
  var U = App.utils, h = App.dom.h, R = App.router;

  /* ---------------- 数据层 ---------------- */
  var Data = App.data = {};

  /* storage.get 每次都会 JSON.parse 出一批新对象，而引擎把命中结果（_sig / hits /
     hitCount）直接挂在岗位对象上。不缓存的话，每次取数都拿到没打标的副本，
     上传的岗位就永远是 0 命中 —— 表现是「上传成功、方向分布也对，但所有能力都是空的」。
     所以这里缓存一份，读写都走同一批对象；改动上传时调 invalidateUploads() 失效。 */
  var _upsCache = null;
  Data.uploads = function () {
    if (!_upsCache) _upsCache = App.storage.get('uploads', []);
    return _upsCache;
  };
  Data.invalidateUploads = function () { _upsCache = null; };

  Data.datasets = function () {
    var list = (window.JOB_DATA.datasets || []).slice();
    Data.uploads().forEach(function (u) { list.push(u.meta); });
    return list;
  };

  Data.companies = function () {
    var list = (window.JOB_DATA.companies || []).slice();
    var seen = {};
    list.forEach(function (c) { seen[c.id] = true; });
    Data.uploads().forEach(function (u) {
      if (!seen[u.meta.companyId]) {
        seen[u.meta.companyId] = true;
        list.push({ id: u.meta.companyId, name: u.meta.companyName, short: u.meta.companyName, kind: 'user', color: '#0d9488', biz: [] });
      }
    });
    return list;
  };

  Data.companyById = function (id) {
    var hit = null;
    Data.companies().forEach(function (c) { if (c.id === id) hit = c; });
    return hit || { id: id, name: '未知公司', kind: 'user', color: '#9c9284', biz: [] };
  };

  Data.datasetOf = function (companyId) {
    var list = Data.datasets(), hit = null;
    list.forEach(function (d) { if (d.companyId === companyId) hit = d; });
    return hit;
  };

  Data.allPositions = function () {
    var list = (window.JOB_DATA.positions || []).slice();
    Data.uploads().forEach(function (u) { list = list.concat(u.positions); });
    /* 兜底再打一次标：任何调用方（App.compute / positionsSel / 质量报告）拿到的
       都是带 hits 的岗位。enrich 内部用 _sig 短路，重复调用不会重算正则。 */
    if (App.state.compiled) App.engine.enrich(list, App.state.compiled);
    return list;
  };

  Data.positionsOfCompany = function (id) {
    return Data.allPositions().filter(function (p) { return p.companyId === id; });
  };

  Data.selectedDatasets = function () {
    var f = App.state.filter, list = Data.datasets();
    return list.filter(function (d) { return !f.c.length || f.c.indexOf(d.companyId) >= 0; });
  };

  /* ---------------- 词典合并 ---------------- */
  function loadDict() {
    var saved = App.storage.get('dict', null);
    var base = JSON.parse(JSON.stringify(window.DICT_DEFAULT));
    if (saved) {
      // 以保存版为准；若内置条目数量变多（数据升级），把缺失的内置项补回来
      var ids = {};
      saved.requirements.forEach(function (r) { ids[r.id] = true; });
      base.requirements.forEach(function (r) { if (!ids[r.id]) saved.requirements.push(r); });
      if (!saved.directions || !saved.directions.length) saved.directions = base.directions;
      saved.groups = saved.groups || base.groups;
      saved.groupColors = saved.groupColors || base.groupColors;
      return saved;
    }
    return base;
  }
  Data.loadDict = loadDict;

  /* ---------------- 启动 ---------------- */
  App.boot = function () {
    App.auth.seed();
    App.state.user = App.auth.current();
    App.state.dict = loadDict();
    App.state.positions = Data.allPositions();
    App.rebuild();
    var sug = window.AI_SUGGESTIONS;
    App.state.aiPending = sug ? sug.items.filter(function (it) {
      return !App.state.dict.requirements.some(function (r) { return r.id === it.id; });
    }).length : 0;
  };

  App.rebuild = function () {
    App.state.compiled = App.engine.compile(App.state.dict);
    App.engine.enrich(App.state.positions, App.state.compiled);
    App.state.cache = {};
    App.parts.paintNav && App.parts.paintNav();
  };

  App.saveDict = function () {
    App.state.dict.version = (App.state.dict.version || 1) + 1;
    App.storage.set('dict', App.state.dict);
    App.rebuild();
    App.state.aiPending = (window.AI_SUGGESTIONS ? window.AI_SUGGESTIONS.items.filter(function (it) {
      return !App.state.dict.requirements.some(function (r) { return r.id === it.id; });
    }).length : 0);
  };

  App.compute = function () {
    var f = App.state.filter, all = App.data.allPositions();
    var pre = App.engine.applyFilter(all, { c: f.c, dirs: f.dirs, biz: f.biz, locs: f.locs, cap: 0 });
    var sel = f.cap ? App.engine.applyFilter(all, f) : pre;
    var key = JSON.stringify(f) + '|' + App.state.compiled.sig + '|' + all.length;
    if (App.state.cache.key === key) return App.state.cache.agg;
    var agg = App.engine.aggregate(sel, pre.length, f);
    App.state.cache = { key: key, agg: agg };
    return agg;
  };

  App.positionsSel = function () {
    var f = App.state.filter;
    return App.engine.applyFilter(App.data.allPositions(), f);
  };

  /* ---------------- 路由表 ---------------- */
  R.def('/login', 'login');
  R.def('/dashboard', 'dashboard');
  R.def('/analysis/distribution', 'dist');
  R.def('/analysis/distribution/d/:dir', 'distDir');
  R.def('/analysis/distribution/d/:dir/p/:pid', 'distDir');
  R.def('/analysis/capability', 'cap');
  R.def('/analysis/capability/g/:group', 'capGroup');
  R.def('/analysis/capability/g/:group/r/:req', 'capReq');
  R.def('/analysis/capability/g/:group/r/:req/p/:pid', 'capReq');
  R.def('/analysis/portrait', 'portrait');
  R.def('/analysis/portrait/d/:dir', 'portraitDir');
  R.def('/analysis/portrait/d/:dir/p/:pid', 'portraitDir');
  R.def('/analysis/compare', 'compare');
  R.def('/data', 'data');
  R.def('/data/upload', 'upload', { admin: true });
  R.def('/data/d/:id/quality', 'quality', { admin: true });
  R.def('/dict', 'dict', { admin: true });
  R.def('/me', 'me');
  R.def('/debug', 'debug');

  App.views.notfound = function (root) {
    root.appendChild(App.parts.empty('页面不存在', '链接可能已失效，回到工作台继续。', '回到工作台', function () { location.hash = '#/dashboard'; }));
  };
  App.views.forbidden = function (root) {
    App.parts.shell(root);
    var view = document.getElementById('view');
    App.dom.clear(view);
    view.appendChild(App.parts.empty('该功能仅管理员可用', '当前账号是普通用户。可以在「我的」里查看权限说明，或用体验账号 admin / admin123 登录。', '返回工作台', function () { location.hash = '#/dashboard'; }));
  };

  /* ---------------- 启动顺序 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    window.addEventListener('error', function (e) {
      App.ui.toast('页面出错：' + (e.message || '未知错误'), 'err');
    });
    try {
      App.boot();
    } catch (e) {
      console.error(e);
      document.getElementById('app').innerHTML = '<div style="padding:40px;font-family:sans-serif">启动失败：' + U.esc(e.message) + '</div>';
      return;
    }
    if (!location.hash) location.hash = '#/dashboard';
    R.render();
  });
})(window.App);

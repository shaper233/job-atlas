/* ============================================================
   engine.js —— 分析内核（纯函数，不碰 DOM，可被 Node 直接测试）
   方向分类 → 要求命中 → 筛选抽样 → 聚合指标
   ============================================================ */
window.App = window.App || {};
(function (App) {
  'use strict';
  var E = App.engine = {};

  function hashId(s) {
    var h = 2166136261;
    s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  /* JS 的 \b 只认 ASCII，中文紧邻英文时会误判（"用LLM" 被当成词边界）。
     这里把 \b 翻译成"含中文的词边界"，与 Python 的 re 保持同一口径，
     这样网页上的频次与既有报告完全一致。 */
  var WORD = '[\\w\\u4e00-\\u9fa5]';
  var B = '(?:(?<!' + WORD + ')(?=' + WORD + ')|(?<=' + WORD + ')(?!' + WORD + '))';
  function jsPattern(p) {
    try { return String(p).replace(/\\b/g, B); } catch (e) { return String(p); }
  }

  E.jsPattern = jsPattern;

  /* ---------- 编译词典 ---------- */
  E.compile = function (dict) {
    var reqs = [], bad = [];
    dict.requirements.forEach(function (r) {
      if (!r.enabled) return;
      var re = null;
      try { re = new RegExp(jsPattern(r.pattern), 'i'); } catch (e) { bad.push(r.name); }
      reqs.push({ id: r.id, name: r.name, group: r.group, re: re });
    });
    var gi = {};
    dict.groups.forEach(function (g, i) { gi[g] = i; });
    reqs.forEach(function (r) { r.gi = gi[r.group] == null ? 2 : gi[r.group]; });

    var rules = dict.directionRules.filter(function (r) { return r.enabled; }).map(function (r) {
      return {
        id: r.id, direction: r.direction,
        res: (r.patterns || []).map(function (p) { try { return new RegExp(p, 'i'); } catch (e) { return null; } }).filter(Boolean)
      };
    });
    return {
      reqs: reqs, rules: rules, bad: bad,
      dirs: dict.directions,
      overrides: dict.overrides || {},
      sig: dict.version + '|' + reqs.length + '|' + rules.length + '|' + reqs.map(function (r) { return r.id; }).join(',')
    };
  };

  /* ---------- 方向分类 ---------- */
  E.classify = function (name, compiled) {
    if (compiled.overrides[name]) return { dir: compiled.overrides[name], from: 'override', matched: null };
    for (var i = 0; i < compiled.rules.length; i++) {
      var rule = compiled.rules[i];
      for (var j = 0; j < rule.res.length; j++) {
        var m = name.match(rule.res[j]);
        if (m) return { dir: rule.direction, from: 'rule', ruleId: rule.id, matched: m[0] };
      }
    }
    return { dir: '应用开发与平台工程', from: 'fallback', matched: null };
  };

  /* ---------- 掌握程度 ----------
     同一项能力，一个岗位写「精通」、另一个写「了解」，分量完全不同。
     只记「有没有」会把这两者抹平，所以命中时顺手把程度也记下来。
     顺序从强到弱，先命中先算；都认不出就留空，不硬猜。 */
  var LEVELS = [
    { k: '精通', re: /精通|深入(理解|掌握|了解)|功底扎实/ },
    { k: '熟练', re: /熟练|娴熟|熟稔/ },
    { k: '熟悉', re: /熟悉|熟识/ },
    { k: '掌握', re: /掌握|会用|能独立/ },
    { k: '理解', re: /理解/ },
    { k: '了解', re: /了解|知悉|知道/ },
    { k: '有实践', re: /(相关)?项目经验|实践|参与过|实战|落地经验|有经验|用过|使用过|接触过/ },
    { k: '加分', re: /优先|加分/ }
  ];
  E.LEVELS = LEVELS.map(function (x) { return x.k; });

  E.levelOf = function (text, idx) {
    if (!text || idx == null || idx < 0) return '';
    var head = String(text).slice(0, idx);
    // 先只看当前分句（「熟悉 Java、Python」里 Python 要跟着前面的「熟悉」走，
    // 所以分句只切在 ；。换行 和全角逗号 上，不切顿号、也不切半角逗号）
    var cut = -1, seps = ['；', ';', '。', '\n', '\r', '，'];
    for (var i = 0; i < seps.length; i++) cut = Math.max(cut, head.lastIndexOf(seps[i]));
    var narrow = head.slice(cut + 1);
    var wide = head.slice(Math.max(0, idx - 24));
    function pick(s) {
      for (var j = 0; j < LEVELS.length; j++) if (LEVELS[j].re.test(s)) return LEVELS[j].k;
      return '';
    }
    return pick(narrow) || pick(wide);
  };

  /* ---------- 要求命中 ---------- */
  E.match = function (text, compiled) {
    var ids = [], ctx = {}, lv = {};
    text = text || '';
    for (var i = 0; i < compiled.reqs.length; i++) {
      var r = compiled.reqs[i];
      if (!r.re) continue;
      var m = r.re.exec(text);
      if (m) { ids.push(r.id); ctx[r.id] = m[0]; lv[r.id] = E.levelOf(text, m.index); }
    }
    return { ids: ids, ctx: ctx, lv: lv };
  };

  /* ---------- 打标（幂等，按词典签名缓存） ---------- */
  E.enrich = function (positions, compiled) {
    positions.forEach(function (p) {
      if (p._sig === compiled.sig) return;
      var m = E.match(p.reqText, compiled);
      p.hits = m.ids;
      p.hitCtx = m.ctx;
      p.hitLevel = m.lv;
      p.hitCount = m.ids.length;
      p._sig = compiled.sig;
    });
    return positions;
  };

  /* ---------- 筛选 + 确定性抽样 ---------- */
  E.applyFilter = function (positions, f) {
    f = f || {};
    var cs = f.c || [], ds = f.dirs || [], bs = f.biz || [], ls = f.locs || [];
    var out = positions.filter(function (p) {
      if (cs.length && cs.indexOf(p.companyId) < 0) return false;
      if (ds.length && ds.indexOf(p.dir) < 0) return false;
      if (bs.length && !(p.biz || []).some(function (b) { return bs.indexOf(b) >= 0; })) return false;
      if (ls.length && !(p.loc || []).some(function (l) { return ls.indexOf(l) >= 0; })) return false;
      return true;
    });
    if (f.cap > 0) {
      var byCo = {};
      out.forEach(function (p) { (byCo[p.companyId] = byCo[p.companyId] || []).push(p); });
      out = [];
      Object.keys(byCo).forEach(function (k) {
        var arr = byCo[k].slice().sort(function (a, b) { return hashId(a.id) - hashId(b.id); });
        out = out.concat(arr.slice(0, f.cap));
      });
    }
    return out;
  };

  /* ---------- 聚合 ---------- */
  E.aggregate = function (sel, universeSize, filter) {
    var compiled = App.state.compiled, dict = App.state.dict;
    var n = sel.length, i;
    var byDir = {}, reqCount = {}, reqByDirMap = {}, dirHitSum = {}, dirCompany = {}, covered = 0, hitTotal = 0;
    compiled.dirs.forEach(function (d) { byDir[d.name] = 0; dirHitSum[d.name] = 0; dirCompany[d.name] = {}; });
    compiled.reqs.forEach(function (r) { reqCount[r.id] = 0; reqByDirMap[r.id] = {}; });

    for (i = 0; i < n; i++) {
      var p = sel[i];
      var d = p.dir;
      if (byDir[d] == null) { byDir[d] = 0; dirHitSum[d] = 0; dirCompany[d] = {}; }
      byDir[d]++;
      dirHitSum[d] += p.hitCount || 0;
      dirCompany[d][p.companyId] = (dirCompany[d][p.companyId] || 0) + 1;
      if (p.hitCount) covered++;
      hitTotal += p.hitCount || 0;
      var hs = p.hits || [];
      for (var j = 0; j < hs.length; j++) {
        var rid = hs[j];
        if (reqCount[rid] == null) continue;
        reqCount[rid]++;
        reqByDirMap[rid][d] = (reqByDirMap[rid][d] || 0) + 1;
      }
    }

    var dirs = compiled.dirs.filter(function (d) { return byDir[d.name] > 0; }).map(function (d) {
      var dn = byDir[d.name];
      return {
        dir: d.name, slug: d.slug, color: d.color, n: dn,
        pct: round1(dn / n * 100),
        avgReq: round1(dirHitSum[d.name] / dn),
        byCompany: dirCompany[d.name]
      };
    }).sort(function (a, b) {
      // 默认按岗位数量降序；数量相同时，平均要求数多的排前面
      return b.n - a.n || b.avgReq - a.avgReq || a.dir.localeCompare(b.dir, 'zh');
    });

    var reqGlobal = compiled.reqs.map(function (r) {
      return { id: r.id, name: r.name, group: r.group, gi: r.gi, count: reqCount[r.id], pct: round1(reqCount[r.id] / n * 100) };
    }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh'); });

    var matrix = {}, dirTop = {}, lift = {}, reqByDir = {};
    dirs.forEach(function (d) {
      matrix[d.dir] = {};
      var arr = [];
      compiled.reqs.forEach(function (r) {
        var c = (reqByDirMap[r.id][d.dir] || 0);
        matrix[d.dir][r.id] = { count: c, pct: round1(c / d.n * 100) };
        if (c > 0) arr.push({ id: r.id, name: r.name, group: r.group, count: c, pct: round1(c / d.n * 100) });
      });
      dirTop[d.dir] = arr.slice().sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, 'zh'); }).slice(0, 16);
      lift[d.dir] = arr.filter(function (x) { return x.count >= 2; }).map(function (x) {
        var g = reqGlobal.filter(function (y) { return y.id === x.id; })[0];
        return { id: x.id, name: x.name, count: x.count, pct: x.pct, lift: round1(x.pct - (g ? g.pct : 0)) };
      }).sort(function (a, b) { return b.lift - a.lift; }).slice(0, 6);
    });

    compiled.reqs.forEach(function (r) {
      reqByDir[r.id] = {};
      compiled.dirs.forEach(function (d) {
        var dd = matrix[d.name];
        if (!dd) return;
        reqByDir[r.id][d.name] = dd[r.id];
      });
    });

    var groupStats = {};
    compiled.reqs.forEach(function (r) {
      var g = groupStats[r.group] = groupStats[r.group] || { reqCount: 0, hits: 0 };
      g.reqCount++; g.hits += reqCount[r.id];
    });

    return {
      total: n, universe: universeSize, covered: covered,
      avgReq: n ? round1(hitTotal / n) : 0,
      dictSize: compiled.reqs.length,
      explainRate: n && compiled.reqs.length ? round1(hitTotal / (n * compiled.reqs.length) * 100) : 0,
      dirs: dirs, reqGlobal: reqGlobal, matrix: matrix, reqByDir: reqByDir,
      dirTop: dirTop, lift: lift, groupStats: groupStats,
      companies: (function () {
        var m = {}; sel.forEach(function (p) { m[p.companyId] = (m[p.companyId] || 0) + 1; }); return m;
      })(),
      sig: JSON.stringify(filter || {}) + '|' + compiled.sig + '|' + n
    };
  };

  /* ---------- 公司差异 ---------- */
  E.diff = function (aPos, bPos, dict) {
    var nA = aPos.length, nB = bPos.length, i;
    var dirA = {}, dirB = {}, reqA = {}, reqB = {};
    function bump(o, k) { o[k] = (o[k] || 0) + 1; }
    aPos.forEach(function (p) { bump(dirA, p.dir); (p.hits || []).forEach(function (h) { bump(reqA, h); }); });
    bPos.forEach(function (p) { bump(dirB, p.dir); (p.hits || []).forEach(function (h) { bump(reqB, h); }); });
    var dirs = dict.directions.map(function (d) {
      var pa = nA ? round1((dirA[d.name] || 0) / nA * 100) : 0;
      var pb = nB ? round1((dirB[d.name] || 0) / nB * 100) : 0;
      return { dir: d.name, slug: d.slug, color: d.color, na: dirA[d.name] || 0, nb: dirB[d.name] || 0, pa: pa, pb: pb, delta: round1(pa - pb) };
    });
    var reqs = dict.requirements.filter(function (r) { return r.enabled; }).map(function (r) {
      var pa = nA ? round1((reqA[r.id] || 0) / nA * 100) : 0;
      var pb = nB ? round1((reqB[r.id] || 0) / nB * 100) : 0;
      return { id: r.id, name: r.name, group: r.group, na: reqA[r.id] || 0, nb: reqB[r.id] || 0, pa: pa, pb: pb, delta: round1(pa - pb) };
    });
    return {
      a: { n: nA }, b: { n: nB },
      dirDelta: dirs.slice().sort(function (x, y) { return Math.abs(y.delta) - Math.abs(x.delta); }),
      reqDelta: reqs.slice().sort(function (x, y) { return Math.abs(y.delta) - Math.abs(x.delta); }),
      common: reqs.filter(function (r) { return r.na > 0 && r.nb > 0; }).sort(function (x, y) { return (y.pa + y.pb) - (x.pa + x.pb); }).slice(0, 6)
    };
  };

  /* ---------- 高亮区间（合并重叠，避免嵌套 mark） ---------- */
  E.ranges = function (text, compiled) {
    var out = [];
    for (var i = 0; i < compiled.reqs.length; i++) {
      var r = compiled.reqs[i];
      if (!r.re) continue;
      var re = new RegExp(r.re.source, 'gi'), m, guard = 0;
      while ((m = re.exec(text)) && guard++ < 400) {
        if (!m[0]) { re.lastIndex++; continue; }
        out.push({ start: m.index, end: m.index + m[0].length, gi: r.gi, name: r.name, id: r.id, lv: E.levelOf(text, m.index) });
      }
    }
    out.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var merged = [];
    out.forEach(function (cur) {
      var last = merged[merged.length - 1];
      if (last && cur.start < last.end) { if (cur.end > last.end) last.end = cur.end; }
      else merged.push({ start: cur.start, end: cur.end, gi: cur.gi, name: cur.name, id: cur.id, lv: cur.lv });
    });
    return merged;
  };
})(window.App);

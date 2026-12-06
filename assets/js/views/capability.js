/* 通用能力：L1 分组榜单 / L2 单项要求跨方向 */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts, C = App.charts;
  var V = App.views;

  function groupStats(agg, group) {
    var items = agg.reqGlobal.filter(function (r) { return r.group === group; });
    var sum = 0; items.forEach(function (r) { sum += r.count; });
    return { items: items, sum: sum, avg: agg.total ? sum / agg.total : 0 };
  }

  V.cap = function (root, route) {
    var agg = App.compute();
    var groups = App.state.dict.groups;
    var active = route.params.group && groups.indexOf(route.params.group) >= 0 ? route.params.group : groups[0];

    P.crumbs([{ t: '可视化分析' }, { t: '各岗位通用能力' }, { t: active }]);
    root.appendChild(P.pageHead('各岗位通用能力', '把招聘要求拆成 ' + agg.dictSize + ' 类能力，看有多少岗位要求它。一个岗位同一项只算一次，基数取当前观测的 ' + agg.total + ' 个岗位。'));
    root.appendChild(P.filterBar(agg));

    root.appendChild(h('div', { class: 'dict-tabs' }, groups.map(function (g) {
      var st = groupStats(agg, g);
      return h('button', {
        class: 'dict-tab' + (g === active ? ' on' : ''),
        text: g + '（' + st.items.length + '）',
        onclick: function () { location.hash = '#/analysis/capability/g/' + encodeURIComponent(g) + App.router.buildQuery(); }
      });
    })));

    var st = groupStats(agg, active);
    var total = agg.total || 1;

    var left = h('div', { class: 'card card-pad' }, [
      h('div', { style: 'display:flex;align-items:baseline;margin-bottom:8px' }, [
        h('h3', { style: 'font-size:13.5px', text: active + ' · 按覆盖岗位数排序' }),
        h('span', { style: 'margin-left:auto;font-size:11px;color:var(--muted-2)', text: '共 ' + st.items.length + ' 项' })
      ]),
      C.bars({
        labelW: 172, valW: 132,
        rows: st.items.map(function (r) {
          return {
            label: r.name, val: r.count, text: U.num(r.count),
            right: r.pct + '%', color: App.state.dict.groupColors[active] || '#b8531a',
            title: r.name + '：' + r.count + ' / ' + agg.total + ' 个岗位'
          };
        }),
        onClick: function (r) {
          var item = st.items.filter(function (x) { return x.name === r.label; })[0];
          location.hash = '#/analysis/capability/g/' + encodeURIComponent(active) + '/r/' + encodeURIComponent(item.id) + App.router.buildQuery({ from: P.here() });
        }
      }),
      h('div', { style: 'margin-top:12px;font-size:11px;color:var(--muted-2)', text: '点任意一条，看它在这 10 个方向里的分布差异' })
    ]);

    var maxItem = st.items[0] || { name: '—', pct: 0 };
    var zeroItems = st.items.filter(function (r) { return !r.count; });
    var right = h('div', {}, [
      h('div', { class: 'card card-pad', style: 'margin-bottom:14px' }, [
        h('h3', { style: 'font-size:13.5px;margin-bottom:10px', text: '这一组说明了什么' }),
        h('p', { style: 'font-size:12.5px;color:var(--muted);line-height:1.8', html: active + ' 共 <b>' + st.items.length + '</b> 项，平均每个岗位命中 <b>' + st.avg.toFixed(1) + '</b> 项。最高的是「' + maxItem.name + '」，覆盖 <b>' + maxItem.pct + '%</b> 的岗位。' }),
        h('div', { style: 'margin-top:12px;display:flex;gap:18px;flex-wrap:wrap' }, [
          h('div', {}, [h('div', { style: 'font-size:11px;color:var(--muted-2)', text: '被要求总次数' }), h('b', { class: 'num', style: 'font-size:17px', text: U.num(st.sum) })]),
          h('div', {}, [h('div', { style: 'font-size:11px;color:var(--muted-2)', text: '没被任何岗位要求' }), h('b', { class: 'num', style: 'font-size:17px;color:' + (zeroItems.length ? 'var(--orange)' : 'var(--ink)'), text: String(zeroItems.length) })])
        ]),
        zeroItems.length ? h('div', { style: 'margin-top:12px;font-size:11.5px;color:#9a4a11;background:var(--orange-bg);padding:8px 10px;border-radius:8px', text: '没被要求：' + zeroItems.map(function (z) { return z.name; }).join('、') + '。可能这批岗位确实不要求，也可能是词典没覆盖到。' }) : null
      ]),
      h('div', { class: 'card card-pad' }, [
        h('h3', { style: 'font-size:13.5px;margin-bottom:8px', text: '四个大类的相对规模' }),
        C.bars({
          labelW: 86, valW: 96,
          rows: groups.map(function (g) {
            var s = groupStats(agg, g);
            return { label: g, val: s.sum, text: U.num(s.sum), right: (agg.total ? (s.sum / agg.total).toFixed(1) : '0') + ' /岗', color: App.state.dict.groupColors[g] };
          })
        })
      ])
    ]);

    root.appendChild(h('div', { class: 'grid-7-5' }, [left, right]));
  };

  V.capGroup = V.cap;

  V.capReq = function (root, route) {
    var agg = App.compute();
    var groups = App.state.dict.groups;
    var reqId = route.params.req;
    var req = null, reqObj = null;
    App.state.dict.requirements.forEach(function (r) { if (r.id === reqId) reqObj = r; });
    agg.reqGlobal.forEach(function (r) { if (r.id === reqId) req = r; });
    var group = (req && req.group) || (reqObj && reqObj.group) || groups[0];

    /* 面包屑跟着「从哪来的」走。从方向详情点进来时还写着"各岗位通用能力"，
       用户会以为自己走错了页面。 */
    var from = route.query && route.query.from ? decodeURIComponent(route.query.from) : '';
    var chain = [{ t: '可视化分析' }];
    if (/^\/analysis\/distribution\/d\//.test(from)) {
      chain.push({ t: '岗位方向分布', href: '#/analysis/distribution' });
      chain.push({ t: P.navLabel(from), href: '#' + from });
    } else if (/^\/analysis\/portrait\/d\//.test(from)) {
      chain.push({ t: '逐方向能力画像', href: '#/analysis/portrait' });
      chain.push({ t: P.navLabel(from), href: '#' + from });
    } else {
      chain.push({ t: '各岗位通用能力', href: '#/analysis/capability' });
      chain.push({ t: group, href: '#/analysis/capability/g/' + encodeURIComponent(group) });
    }
    chain.push({ t: req ? req.name : '未知项' });
    P.crumbs(chain);

    if (!req) {
      root.appendChild(P.empty('这个能力项不在当前词典里', '它可能被停用或删除了。', '返回能力榜单', function () { location.hash = '#/analysis/capability'; }));
      return;
    }

    var byDir = [];
    agg.dirs.forEach(function (d) {
      var cell = (agg.reqByDir[req.id] || {})[d.dir];
      if (!cell) return;
      byDir.push({ dir: d.dir, slug: d.slug, color: d.color, count: cell.count, pct: cell.pct, n: d.n });
    });
    byDir.sort(function (a, b) { return b.pct - a.pct; });

    root.appendChild(P.backBtn(route, '/analysis/capability/g/' + encodeURIComponent(group) + App.router.buildQuery()));
    root.appendChild(h('div', { class: 'detail-head' }, [
      h('div', {}, [
        h('div', { class: 'ttl' }, [h('i', { class: 'dot', style: 'width:10px;height:10px;background:' + (App.state.dict.groupColors[group] || '#b8531a') }), req.name,
          h('span', { class: 'chip', text: group })]),
        h('div', { class: 'stats' }, [
          h('div', {}, [h('b', { class: 'num', text: String(req.count) }), '个岗位要求']),
          h('div', {}, [h('b', { class: 'num', text: req.pct + '%' }), '全部岗位占比']),
          h('div', {}, [h('b', { class: 'num', text: String(byDir.filter(function (x) { return x.count; }).length) }), '个方向出现']),
          h('div', {}, [h('b', { class: 'num', text: (byDir[0] ? byDir[0].pct + '%' : '—') }), byDir[0] ? '最高：' + byDir[0].dir : '方向内最高'])
        ])
      ])
    ]));
    root.appendChild(P.filterBar(agg));

    var positions = App.positionsSel().filter(function (p) { return (p.hits || []).indexOf(req.id) >= 0; });

    /* 掌握程度：同一项能力，「精通」和「了解」不是一回事。
       这里按强弱顺序数一遍，让人一眼看出这项要求整体是什么分量。 */
    var lvCount = {}, lvOrder = App.engine.LEVELS || [];
    positions.forEach(function (p) {
      var lv = (p.hitLevel || {})[req.id];
      if (lv) lvCount[lv] = (lvCount[lv] || 0) + 1;
    });
    var lvUsed = lvOrder.filter(function (k) { return lvCount[k]; });

    var left = h('div', { class: 'card card-pad' }, [
      h('div', { style: 'display:flex;align-items:baseline;margin-bottom:4px' }, [
        h('h3', { style: 'font-size:13.5px', text: '这项要求在 10 个方向里的分布' }),
        h('span', { style: 'margin-left:auto;font-size:11px;color:var(--muted-2)', text: '百分比 = 该方向里要求它的岗位占比' })
      ]),
      h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin-bottom:10px', text: '占比高，说明它在这个方向里几乎是必备条件。' }),
      C.bars({
        labelW: 136, valW: 128,
        rows: byDir.map(function (x) {
          return {
            label: x.dir, sub: x.n + ' 个岗位', val: x.count,
            text: x.count + ' / ' + x.n, right: x.pct + '%',
            color: x.color,
            title: x.dir + '：' + x.count + ' / ' + x.n + '（' + x.pct + '%）'
          };
        })
        /* 这里故意不给 onClick：图表只是用来看分布的，点一下就跳去方向页，
           再从方向页点回来就成了 能力→方向→能力 的死循环（批注 21/22）。 */
      }),
      lvUsed.length
        ? h('div', { class: 'lv-row' }, [
          h('span', { class: 'lv-row-t', text: '岗位写的程度' }),
          h('span', { class: 'lv-chips' }, lvUsed.map(function (k) {
            return h('span', { class: 'lv-chip' }, [P.levelTag(k), h('b', { class: 'num', text: String(lvCount[k]) })]);
          }))
        ])
        : h('div', { class: 'hint-line', style: 'margin-top:12px', text: '这批岗位的原文里没写「熟悉 / 了解 / 有项目经验」这类程度词，所以只能看有没有，看不出深浅。' })
    ]);

    var right = h('div', { class: 'card' }, [
      h('div', { class: 'card-head' }, [h('h3', { text: '要求它的岗位' }), h('span', { class: 'hint', text: positions.length + ' 个' })]),
      h('div', { style: 'padding:10px 12px 14px;max-height:560px;overflow:auto;display:flex;flex-direction:column;gap:8px' },
        positions.length ? positions.slice().sort(function (a, b) { return b.hitCount - a.hitCount; }).map(function (p) { return P.posCard(p); })
          : [P.empty('当前筛选下没有岗位要求它', '提高数量上限或换一个方向看看。')])
    ]);

    root.appendChild(h('div', { class: 'grid-7-5' }, [left, right]));
  };
})(window.App);

/* 方向分布：L1 总览 / L2 方向详情 */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts, C = App.charts;
  var V = App.views;

  function coSegs(d, agg) {
    var cos = App.data.companies();
    return cos.map(function (c) {
      var val = (d.byCompany || {})[c.id] || 0;
      return { key: c.id, val: val, color: c.color, demo: c.kind === 'synthetic', title: c.name + '：' + val + ' 个岗位' };
    }).filter(function (s) { return s.val > 0; });
  }

  V.dist = function (root) {
    var agg = App.compute();
    P.crumbs([{ t: '可视化分析' }, { t: '岗位方向分布' }]);
    root.appendChild(P.pageHead('岗位方向分布', '柱长是岗位数量，段内按公司拆分。想细看某个方向，用下面「快速进入某个方向」的卡片。', [
      h('div', { class: 'seg' }, [
        h('button', { class: App.state.filter.sort === 'count' ? 'on' : '', text: '按数量', onclick: function () { App.router.setFilter({ sort: 'count' }); } }),
        h('button', { class: App.state.filter.sort === 'avg' ? 'on' : '', text: '按平均要求数', onclick: function () { App.router.setFilter({ sort: 'avg' }); } })
      ])
    ]));
    root.appendChild(P.filterBar(agg));

    if (!agg.dirs.length) {
      root.appendChild(h('div', { class: 'card' }, [P.empty('当前筛选下没有岗位', '放宽公司、方向或数量上限再试。', '清除筛选', function () { App.router.setFilter({ c: [], cap: 0, dirs: [], biz: [], locs: [] }); })]));
      return;
    }

    var list = agg.dirs.slice();
    if (App.state.filter.sort === 'avg') list.sort(function (a, b) { return b.avgReq - a.avgReq; });

    var rows = list.map(function (d) {
      return {
        label: d.dir, sub: '平均 ' + d.avgReq.toFixed(1) + ' 项要求',
        total: d.n, segs: coSegs(d, agg),
        note: d.n < 8 ? '样本偏少' : ''
      };
    });

    var card = h('div', { class: 'card card-pad' }, [
      h('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:14px' }, [
        h('div', { class: 'legend' }, App.data.companies().map(function (c) {
          return h('span', {}, [h('i', { class: c.kind === 'synthetic' ? 'demo' : '', style: 'background:' + c.color }), document.createTextNode(c.name + (c.kind === 'synthetic' ? '（示例）' : ''))]);
        })),
        h('span', { style: 'margin-left:auto;font-size:11.5px;color:var(--muted-2)', text: '共 ' + agg.total + ' 个岗位 · ' + agg.dirs.length + ' 个方向' })
      ]),
      /* 这里不给 onClick：整张图是"一眼看配比"的，点了就跳走反而打断阅读。
         要进某个方向，用下面的「快速进入某个方向」卡片，那里有明确入口。 */
      C.stackBars({ rows: rows, total: agg.total }),
      h('div', { style: 'margin-top:16px;padding-top:12px;border-top:1px solid var(--line-2);font-size:11px;color:var(--muted-2);line-height:1.75' }, [
        h('div', { text: '占比 = 该方向岗位数 / 当前观测 ' + agg.total + ' 个岗位。' }),
        App.data.companies().some(function (c) { return c.kind === 'synthetic'; })
          ? h('div', { text: '橙色段 = 星驰科技的示例数据，仅用于演示跨公司对比。' }) : null
      ])
    ]);
    root.appendChild(card);

    /* 方向卡片预览 */
    root.appendChild(h('div', { class: 'section-title', text: '快速进入某个方向' }));
    root.appendChild(h('div', { class: 'grid-auto' }, list.map(function (d) {
      var top = (agg.lift[d.dir] || []).slice(0, 2);
      return h('div', {
        class: 'pos-card', tabindex: '0', role: 'button',
        onclick: function () { location.hash = '#/analysis/distribution/d/' + d.slug + App.router.buildQuery(); }
      }, [
        h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
          h('i', { class: 'dot', style: 'background:' + d.color }),
          h('b', { text: d.dir }),
          h('span', { class: 'hits num', text: d.n + ' 个' })
        ]),
        h('div', { class: 'row' }, top.map(function (t) { return h('span', { class: 'chip', text: t.name }); })),
        h('div', { style: 'font-size:11.5px;color:var(--muted);margin-top:8px', text: '平均 ' + d.avgReq.toFixed(1) + ' 项要求 · 占 ' + d.pct + '%' })
      ]);
    })));
  };

  V.distDir = function (root, route) {
    var agg = App.compute();
    var dmeta = U.dirBySlug(route.params.dir);
    if (!dmeta) { root.appendChild(P.empty('方向不存在', '这个方向链接已失效。', '返回方向分布', function () { location.hash = '#/analysis/distribution'; })); return; }
    var d = agg.dirs.filter(function (x) { return x.dir === dmeta.name; })[0];
    P.crumbs([{ t: '可视化分析' }, { t: '岗位方向分布', href: '#/analysis/distribution' }, { t: dmeta.name }]);

    if (!d) {
      root.appendChild(P.pageHead(dmeta.name, dmeta.desc));
      root.appendChild(P.filterBar(agg));
      root.appendChild(h('div', { class: 'card' }, [P.empty('该方向在当前观测范围内没有岗位', '可能是被数量上限抽样掉，或方向筛选未包含它。', '提高上限到不限', function () { App.router.setFilter({ cap: 0 }); })]));
      return;
    }

    root.appendChild(P.backBtn(route, '/analysis/distribution' + App.router.buildQuery()));
    root.appendChild(h('div', { class: 'detail-head' }, [
      h('div', {}, [
        h('div', { class: 'ttl' }, [h('i', { class: 'dot', style: 'width:10px;height:10px;background:' + dmeta.color }), dmeta.name,
          d.n < 8 ? h('span', { class: 'chip o', text: '样本偏少' }) : null]),
        h('p', { class: 'desc-line' }, [h('b', { text: '方向描述：' }), document.createTextNode(dmeta.desc)]),
        h('div', { class: 'stats' }, [
          h('div', {}, [h('b', { class: 'num', text: String(d.n) }), '个岗位']),
          h('div', {}, [h('b', { class: 'num', text: d.pct + '%' }), '占当前观测']),
          h('div', {}, [h('b', { class: 'num', text: d.avgReq.toFixed(1) }), '项平均要求']),
          h('div', {}, [h('b', { class: 'num', text: String(d.byCompany[App.data.companies()[0].id] || 0) }), '个来自阿里'])
        ])
      ])
    ]));
    root.appendChild(P.filterBar(agg));

    var positions = App.positionsSel().filter(function (p) { return p.dir === dmeta.name; });
    var rep = positions.slice().sort(function (a, b) { return b.hitCount - a.hitCount; });
    var seen = {}, reps = [];
    rep.forEach(function (p) { if (!seen[p.name] && reps.length < 3) { seen[p.name] = true; reps.push(p); } });

    var topReqs = (agg.dirTop[dmeta.name] || []).slice(0, 12);
    var left = h('div', { class: 'card card-pad' }, [
      h('div', { style: 'display:flex;align-items:baseline;margin-bottom:8px' }, [
        h('h3', { style: 'font-size:13.5px', text: '该方向最常被要求的能力' }),
        h('span', { style: 'margin-left:auto;font-size:11px;color:var(--muted-2)', text: '百分比 = 该方向 ' + d.n + ' 个岗位里要求的比例' })
      ]),
      C.bars({
        labelW: 150,
        rows: topReqs.map(function (r) {
          return { label: r.name, val: r.count, text: r.count, right: r.pct + '%', color: App.state.dict.groupColors[r.group] || '#b8531a' };
        })
        /* 二级页的图表只读：点了会跳到能力详情，而能力详情又能跳回方向，
           来回跳容易迷路（批注 21/22/24）。要找某项能力，从「通用能力」榜单进。 */
      })
    ]);

    var right = h('div', { class: 'card card-pad' }, [
      h('h3', { style: 'font-size:13.5px;margin-bottom:4px', text: '代表岗位' }),
      h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin-bottom:10px', text: '挑了三个要求写得最具体的岗位' }),
      h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, reps.map(function (p) { return P.posCard(p); })),
      h('div', { style: 'margin-top:14px' }, [
        P.hint('想看这个方向的能力画像，从左侧「逐方向能力画像」里选「' + dmeta.name + '」。')
      ])
    ]);

    root.appendChild(h('div', { class: 'grid-7-5' }, [left, right]));

    root.appendChild(h('div', { class: 'section-title', text: '该方向的岗位清单（' + positions.length + '）' }));
    root.appendChild(P.table([
      { t: '岗位名称', render: function (p) { return h('div', {}, [h('div', { class: 'cell-name', text: p.name }), p.synthetic ? h('div', { class: 'cell-sub', text: '示例数据 · ' + (p.flags && p.flags.shortReq ? 'JD 偏短' : '构造 JD') }) : null]); } },
      { t: '公司', cls: 'nw', render: function (p) { return App.data.companyById(p.companyId).name; } },
      { t: '事业部', render: function (p) { return U.short((p.biz || []).join(' / '), 26); } },
      { t: '城市', render: function (p) { return U.short((p.loc || []).join(' / ') || '—', 18); } },
      { t: '命中要求', cls: 'nw', render: function (p) { return h('span', { class: 'chip b', text: p.hitCount + ' 项' }); } },
      { t: '更新', cls: 'nw', render: function (p) { return p.updatedAt || '—'; } }
    ], positions.slice().sort(function (a, b) { return b.hitCount - a.hitCount; }), {
      scroll: true,
      onRow: function (p) { V.drawer.open(p.id); }
    }));
  };
})(window.App);

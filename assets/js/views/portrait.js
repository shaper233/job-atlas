/* 逐方向能力画像：L1 方向选择 / L2 分化 + 条形/雷达 */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts, C = App.charts;
  var V = App.views;

  V.portrait = function (root) {
    var agg = App.compute();
    P.crumbs([{ t: '可视化分析' }, { t: '逐方向能力画像' }]);
    root.appendChild(P.pageHead('逐方向能力画像', '同一项能力在不同方向的权重完全不同。先选一个方向，再看它相对全局高在哪里、低在哪里。'));
    root.appendChild(P.filterBar(agg));

    if (!agg.dirs.length) {
      root.appendChild(h('div', { class: 'card' }, [P.empty('当前筛选下没有岗位', '放宽条件后再看画像。', '清除筛选', function () { App.router.setFilter({ c: [], cap: 0, dirs: [], biz: [], locs: [] }); })]));
      return;
    }

    root.appendChild(h('div', { class: 'grid-auto' }, agg.dirs.map(function (d) {
      // 卡片预览用 lift 而不是 count：像「计算机/软件/AI 相关专业」这种每方向都 90% 的通用项
      // 放上去四张卡长得一模一样，看不出「这个方向特殊在哪」
      var top = (agg.lift[d.dir] || []).slice(0, 3);
      return h('div', {
        class: 'pos-card', tabindex: '0', role: 'button',
        onclick: function () { location.hash = '#/analysis/portrait/d/' + d.slug + App.router.buildQuery(); }
      }, [
        h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
          h('i', { class: 'dot', style: 'background:' + d.color }),
          h('b', { text: d.dir }),
          h('span', { class: 'hits num', text: d.n + ' 岗' })
        ]),
        h('div', { style: 'font-size:11.5px;color:var(--muted);margin-top:6px', text: '平均 ' + d.avgReq.toFixed(1) + ' 项要求 · 占 ' + d.pct + '%' }),
        h('div', { class: 'row' }, top.map(function (t) {
          return h('span', { class: 'chip', text: t.name + ' +' + t.lift + ' 个点' });
        })),
        h('div', { style: 'margin-top:10px;font-size:11.5px;font-weight:700;color:var(--blue)', text: '查看画像 →' })
      ]);
    })));
  };

  V.portraitDir = function (root, route) {
    var agg = App.compute();
    var dmeta = U.dirBySlug(route.params.dir);
    if (!dmeta) { root.appendChild(P.empty('方向不存在', '链接可能失效。', '返回画像列表', function () { location.hash = '#/analysis/portrait'; })); return; }
    var d = agg.dirs.filter(function (x) { return x.dir === dmeta.name; })[0];
    P.crumbs([{ t: '可视化分析' }, { t: '逐方向能力画像', href: '#/analysis/portrait' }, { t: dmeta.name }]);

    if (!d) {
      root.appendChild(P.pageHead(dmeta.name, dmeta.desc));
      root.appendChild(P.filterBar(agg));
      root.appendChild(h('div', { class: 'card' }, [P.empty('该方向在当前筛选下没有岗位', '提高数量上限或调整筛选。', '提高上限到不限', function () { App.router.setFilter({ cap: 0 }); })]));
      return;
    }

    var view = route.query.tab === 'radar' ? 'radar' : 'bar';
    var items = agg.reqGlobal.map(function (r) {
      var cell = (agg.reqByDir[r.id] || {})[dmeta.name] || { count: 0, pct: 0 };
      return { id: r.id, name: r.name, group: r.group, count: cell.count, pct: cell.pct, global: r.pct, lift: U.one(cell.pct - r.pct) };
    }).filter(function (x) { return x.count >= 2; });

    var up = items.filter(function (x) { return x.lift >= 2; }).sort(function (a, b) { return b.lift - a.lift; }).slice(0, 5);
    var down = items.filter(function (x) { return x.lift <= -2; }).sort(function (a, b) { return a.lift - b.lift; }).slice(0, 4);
    var diverge = up.concat(down).sort(function (a, b) { return b.lift - a.lift; });

    root.appendChild(P.backBtn(route, '/analysis/portrait'));
    root.appendChild(h('div', { class: 'detail-head' }, [
      h('div', {}, [
        h('div', { class: 'ttl' }, [h('i', { class: 'dot', style: 'width:10px;height:10px;background:' + dmeta.color }), dmeta.name,
          d.n < 8 ? h('span', { class: 'chip o', text: '样本偏少，形状仅供参考' }) : null]),
        h('p', { class: 'desc-line' }, [h('b', { text: '方向描述：' }), document.createTextNode(dmeta.desc)]),
        h('div', { class: 'stats' }, [
          h('div', {}, [h('b', { class: 'num', text: String(d.n) }), '个岗位']),
          h('div', {}, [h('b', { class: 'num', text: d.avgReq.toFixed(1) }), '项平均要求']),
          h('div', {}, [h('b', { class: 'num', text: String(up.length) }), '项显著高于全局']),
          h('div', {}, [h('b', { class: 'num', text: String(down.length) }), '项显著低于全局'])
        ])
      ]),
      h('div', { style: 'margin-left:auto' }, [
        h('div', { class: 'seg' }, [
          h('button', { class: view === 'bar' ? 'on' : '', text: '条形对照', onclick: function () { location.hash = '#/analysis/portrait/d/' + dmeta.slug + App.router.buildQuery({ tab: 'bar' }); } }),
          h('button', { class: view === 'radar' ? 'on' : '', text: '雷达', onclick: function () { location.hash = '#/analysis/portrait/d/' + dmeta.slug + App.router.buildQuery({ tab: 'radar' }); } })
        ])
      ])
    ]));
    root.appendChild(P.filterBar(agg));

    /* 分区 A：分化条 */
    var a = h('div', { class: 'card card-pad' }, [
      h('h3', { style: 'font-size:13.5px', text: '这个方向更看重什么、更不看什么' }),
      h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin:4px 0 12px', text: '只列差异明显的项：比全部岗位高出或低出 2 个点以上，且至少有 2 个岗位要求。' }),
      diverge.length ? C.diverging({
        rows: diverge.map(function (x) {
          return { label: x.name, sub: x.count + ' / ' + d.n, val: x.lift, right: x.pct + '% vs ' + x.global + '%' };
        })
      }) : h('div', { style: 'font-size:12px;color:var(--muted);padding:10px 0', text: '这个方向的要求结构和整体差别不大，没有特别突出或特别不看重的项。' }),
      h('div', { style: 'margin-top:12px;font-size:11px;color:var(--muted-2)', text: '橙色向右 = 比整体更看重；灰色向左 = 比整体更不看重。' })
    ]);

    /* 分区 B：条形 / 雷达 */
    var top12 = (agg.dirTop[dmeta.name] || []).slice(0, 12);
    var bBody;
    if (view === 'radar') {
      var axes = items.slice().sort(function (x, y) { return Math.abs(y.lift) - Math.abs(x.lift); }).slice(0, 8);
      bBody = h('div', {}, [
        h('div', { class: 'radar-wrap' }, [C.radar({
          size: 330,
          axes: axes.map(function (x) { return x.name; }),
          series: [
            { name: dmeta.name, color: dmeta.color, values: axes.map(function (x) { return x.pct; }) },
            { name: '全局', color: '#9c9284', values: axes.map(function (x) { return x.global; }), dash: true, fill: 0 }
          ]
        })]),
        h('div', { class: 'radar-legend' }, [
          h('span', {}, [h('i', { style: 'background:' + dmeta.color }), document.createTextNode(dmeta.name + '（方向内覆盖率）')]),
          h('span', {}, [h('i', { style: 'background:#9c9284' }), document.createTextNode('全局覆盖率')])
        ]),
        h('div', { style: 'text-align:center;font-size:11px;color:var(--muted-2);margin-top:6px', text: '每个角是一种能力，越靠外表示这个方向里要求它的岗位越多。' })
      ]);
    } else {
      bBody = h('div', {}, [
        C.bars({
          labelW: 160, valW: 122,
          rows: top12.map(function (r) {
            return {
              label: r.name, val: r.count, text: r.pct + '%',
              right: '整体 ' + (agg.reqGlobal.filter(function (g) { return g.id === r.id; })[0] || {}).pct + '%',
              color: App.state.dict.groupColors[r.group] || '#b8531a'
            };
          })
          /* 二级页图表只读，避免 方向→能力→方向 来回跳（批注 24） */
        }),
        h('div', { style: 'margin-top:12px;font-size:11px;color:var(--muted-2)', text: '条形 = 这个方向里要求它的岗位比例，右侧灰字是全部岗位里的比例。' })
      ]);
    }
    var b = h('div', { class: 'card card-pad' }, [
      h('h3', { style: 'font-size:13.5px;margin-bottom:6px', text: '要求结构' }),
      bBody
    ]);

    root.appendChild(h('div', { class: 'grid-7-5' }, [a, b]));

    /* 分区 C：代表岗位 */
    var positions = App.positionsSel().filter(function (p) { return p.dir === dmeta.name; });
    var reps = positions.slice().sort(function (x, y) { return y.hitCount - x.hitCount; }).slice(0, 3);
    root.appendChild(h('div', { class: 'section-title', text: '代表岗位' }));
    root.appendChild(h('div', { class: 'grid-3' }, reps.map(function (p) { return P.posCard(p); })));
    root.appendChild(h('div', { style: 'margin-top:14px' }, [
      P.hint('想看这个方向全部 ' + positions.length + ' 个岗位，从左侧「方向分布」里选「' + dmeta.name + '」。')
    ]));
  };
})(window.App);

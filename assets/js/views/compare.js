/* 公司对比 */
App.views.compare = function (root) {
  var h = App.dom.h, U = App.utils, P = App.parts, C = App.charts;
  P.crumbs([{ t: '可视化分析' }, { t: '公司对比' }]);

  var cos = App.data.companies().filter(function (c) { return App.data.positionsOfCompany(c.id).length > 0; });
  if (cos.length < 2) {
    root.appendChild(P.pageHead('公司对比', '需要至少两家公司的数据才能对比。'));
    root.appendChild(h('div', { class: 'card card-pad' }, [
      P.notice('info', '目前只有 <b>' + (cos[0] ? cos[0].name : '—') + '</b> 一家公司的数据。上传另一家公司的岗位集后，这里会自动出现对比。'),
      h('div', { style: 'margin-top:14px' }, [h('button', { class: 'btn btn-sm', text: '去数据集管理', onclick: function () { location.hash = '#/data'; } })])
    ]));
    return;
  }

  var qa = location.hash.match(/[?&]a=([^&]+)/), qb = location.hash.match(/[?&]b=([^&]+)/);
  var idA = qa ? decodeURIComponent(qa[1]) : cos[0].id;
  var idB = qb ? decodeURIComponent(qb[1]) : cos[1].id;
  if (idA === idB) idB = cos.filter(function (c) { return c.id !== idA; })[0].id;

  function sel(id, which) {
    var s = h('select', { class: 'select', style: 'max-width:208px' }, cos.map(function (c) {
      return h('option', { value: c.id, text: c.name + (c.kind === 'synthetic' ? '（示例）' : ''), selected: c.id === id });
    }));
    s.onchange = function () {
      var other = which === 'a' ? idB : idA;
      if (s.value === other) { App.ui.toast('两边不能是同一家公司', 'err'); s.value = id; return; }
      location.hash = '#/analysis/compare?a=' + encodeURIComponent(which === 'a' ? s.value : idA) + '&b=' + encodeURIComponent(which === 'b' ? s.value : idB);
    };
    return s;
  }

  var f = App.state.filter;
  function pick(cid) {
    return App.data.positionsOfCompany(cid).filter(function (p) {
      if (f.dirs.length && f.dirs.indexOf(p.dir) < 0) return false;
      if (f.biz.length && !(p.biz || []).some(function (b) { return f.biz.indexOf(b) >= 0; })) return false;
      if (f.locs.length && !(p.loc || []).some(function (l) { return f.locs.indexOf(l) >= 0; })) return false;
      return true;
    });
  }
  var A = pick(idA), B = pick(idB);
  var diff = App.engine.diff(A, B, App.state.dict);
  var coA = App.data.companyById(idA), coB = App.data.companyById(idB);

  root.appendChild(P.pageHead('公司对比', '两家在方向配比、能力要求上的差异。左右两条对照，橙色长的一边就是它更看重的地方。', [
    h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
      sel(idA, 'a'), h('span', { style: 'color:var(--muted);font-size:12px', text: 'vs' }), sel(idB, 'b')
    ])
  ]));

  var cards = h('div', { class: 'grid-2', style: 'margin-bottom:16px' }, [coA, coB].map(function (c, i) {
    var n = i === 0 ? diff.a.n : diff.b.n;
    return h('div', { class: 'card card-pad', style: 'display:flex;align-items:center;gap:14px' }, [
      h('div', { style: 'width:40px;height:40px;border-radius:2px;background:' + c.color + '1a;display:grid;place-items:center;color:' + c.color + ';font-weight:800', text: c.short || c.name.slice(0, 2) }),
      h('div', { style: 'flex:1' }, [
        h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
          h('b', { style: 'font-size:14px', text: c.name }),
          c.kind === 'synthetic' ? h('span', { class: 'chip chip-demo', text: '示例数据' }) : h('span', { class: 'chip g', text: '真实岗位数据' })
        ]),
        h('div', { style: 'font-size:11.5px;color:var(--muted);margin-top:4px', text: n + ' 个岗位参与对比' + (f.dirs.length || f.locs.length || f.biz.length ? '（已按筛选条件收窄）' : '') })
      ])
    ]);
  }));
  root.appendChild(cards);

  /* 方向占比差异 */
  var dirRows = diff.dirDelta.filter(function (x) { return x.na || x.nb; }).slice(0, 10);
  root.appendChild(h('div', { class: 'card card-pad', style: 'margin-bottom:16px' }, [
    h('h3', { style: 'font-size:13.5px', text: '方向配比差异' }),
    h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin:4px 0 12px', text: '橙色向右 = ' + coA.short + ' 更看重；橙色向左 = ' + coB.short + ' 更看重。' }),
    C.diverging({
      rows: dirRows.map(function (x) {
        return { label: x.dir, sub: x.na + ' vs ' + x.nb, val: x.delta, right: x.pa + '% vs ' + x.pb + '%' };
      }),
      onClick: function (r) {
        var hit = dirRows.filter(function (x) { return x.dir === r.label; })[0];
        if (hit) location.hash = '#/analysis/distribution/d/' + hit.slug;
      }
    })
  ]));

  /* 要求差异双列 */
  var moreA = diff.reqDelta.filter(function (r) { return r.delta > 0 && r.na >= 3; }).slice(0, 6);
  var moreB = diff.reqDelta.filter(function (r) { return r.delta < 0 && r.nb >= 3; })
    .sort(function (a, b) { return a.delta - b.delta; }).slice(0, 6);
  var maxD = Math.max.apply(null, moreA.concat(moreB).map(function (r) { return Math.abs(r.delta); }).concat([1]));

  function side(list, cls, isA) {
    return h('div', { class: 'diff-side' }, list.length ? list.map(function (r) {
      var w = Math.abs(r.delta) / maxD * 100;
      return h('div', { style: 'display:flex;flex-direction:column;gap:3px' }, [
        h('div', { style: 'display:flex;align-items:baseline;gap:6px;font-size:11.5px' }, [
          h('span', { style: 'color:var(--ink-2);font-weight:600', text: r.name }),
          h('span', { class: 'num', style: 'margin-left:auto;color:var(--muted-2);font-size:10.5px', text: (isA ? r.pa : r.pb) + '% vs ' + (isA ? r.pb : r.pa) + '%' })
        ]),
        h('div', { class: 'diff-bar ' + cls, style: 'width:' + Math.max(12, w) + '%;' + (isA ? '' : 'margin-left:auto'), text: '+' + Math.abs(r.delta) + ' 个点' })
      ]);
    }) : [h('div', { style: 'font-size:11.5px;color:var(--muted-2);padding:10px 0', text: '没有显著更高的项' })]);
  }

  root.appendChild(h('div', { class: 'card card-pad', style: 'margin-bottom:16px' }, [
    h('h3', { style: 'font-size:13.5px', text: '能力要求差异' }),
    h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin:4px 0 14px', text: '只取差异最大的项；括号内是两家的覆盖率（' + coA.short + ' 在前）。' }),
    h('div', { class: 'diff-cols' }, [
      h('div', {}, [h('div', { style: 'font-size:11.5px;font-weight:700;color:var(--ink);margin-bottom:8px', text: coA.short + ' 明显更高' }), side(moreA, 'light', true)]),
      h('div', { class: 'diff-mid', style: 'align-self:start;padding-top:6px', text: '' }),
      h('div', {}, [h('div', { style: 'font-size:11.5px;font-weight:700;color:var(--ink);margin-bottom:8px;text-align:right', text: coB.short + ' 明显更高' }), side(moreB, 'light2', false)])
    ])
  ]));

  /* 共同底座 */
  root.appendChild(h('div', { class: 'card card-pad' }, [
    h('h3', { style: 'font-size:13.5px', text: '共同底座' }),
    h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin:4px 0 12px', text: '两家覆盖率都高的项，说明它不是某家特色，而是这个行业的通用门槛。' }),
    C.bars({
      labelW: 172, valW: 150,
      rows: diff.common.map(function (r) {
        return { label: r.name, val: r.pa, text: r.pa + '%', right: coB.short + ' ' + r.pb + '%', color: App.state.dict.groupColors[r.group] || '#b8531a' };
      })
    }),
    h('div', { style: 'margin-top:16px;padding-top:12px;border-top:1px solid var(--line-2)' }, [
      h('button', { class: 'btn btn-sm', text: '回到方向分布', onclick: function () { location.hash = '#/analysis/distribution'; } })
    ])
  ]));
};

/* 数据质量报告 */
App.views.quality = function (root, route) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  var id = route.params.id;
  var ds = null;
  App.data.datasets().forEach(function (d) { if (d.id === id) ds = d; });
  if (!ds) {
    root.appendChild(P.empty('数据集不存在', '它可能已经被删除。', '返回数据集管理', function () { location.hash = '#/data'; }));
    return;
  }
  var co = App.data.companyById(ds.companyId);
  var positions = App.data.allPositions().filter(function (p) {
    return App.data.datasetOf(p.companyId) && App.data.datasetOf(p.companyId).id === ds.id;
  });
  // 种子数据集按 companyId 归属，上传数据集按 id 前缀归属
  if (!positions.length) positions = App.data.allPositions().filter(function (p) { return p.companyId === ds.companyId; });

  P.crumbs([{ t: '数据与规则' }, { t: '数据集管理', href: '#/data' }, { t: '质量报告' }]);

  var emptyReq = positions.filter(function (p) { return !p.reqText; }).length;
  var emptyName = positions.filter(function (p) { return !p.name; }).length;
  var shortReq = positions.filter(function (p) { return p.reqText && p.reqText.length < 60; }).length;
  var noHit = positions.filter(function (p) { return !p.hitCount; }).length;
  var avg = positions.length ? Math.round(positions.reduce(function (s, p) { return s + (p.reqText || '').length; }, 0) / positions.length) : 0;
  var ids = {}, dups = [];
  positions.forEach(function (p) { if (ids[p.rawId]) dups.push(p.rawId); ids[p.rawId] = true; });
  var byDir = {};
  positions.forEach(function (p) { byDir[p.dir] = (byDir[p.dir] || 0) + 1; });
  var noLink = positions.filter(function (p) { return !p.link; }).length;
  var noLoc = positions.filter(function (p) { return !(p.loc || []).length; }).length;

  root.appendChild(P.backBtn(route, '/data'));
  root.appendChild(P.pageHead('质量报告 · ' + ds.name, co.name + ' · ' + U.num(ds.rows) + ' 条 · 编码 ' + ds.encoding + ' · 上传于 ' + ds.uploadedAt, [
    h('button', { class: 'btn btn-sm', text: '导出 CSV', onclick: function () { App.views.exportCSV(ds); } })
  ]));

  root.appendChild(h('div', { class: 'q-grid', style: 'margin-bottom:16px' }, [
    h('div', { class: 'q-item' }, [h('b', { class: 'num', text: U.num(positions.length) }), h('span', { text: '岗位条数' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', text: avg + ' 字' }), h('span', { text: '平均要求长度' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', style: 'color:' + (dups.length ? 'var(--red)' : 'var(--green)'), text: String(dups.length) }), h('span', { text: '重复 id' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', style: 'color:' + (noHit ? 'var(--orange)' : 'var(--ink)'), text: String(noHit) }), h('span', { text: '未命中任何能力项' })])
  ]));

  root.appendChild(h('div', { class: 'grid-2', style: 'margin-bottom:16px' }, [
    h('div', { class: 'card card-pad' }, [
      h('h3', { style: 'font-size:13.5px;margin-bottom:12px', text: '数据完整度' }),
      App.charts.bars({
        labelW: 130, valW: 116,
        rows: [
          { label: '缺岗位名称', val: emptyName, text: emptyName, right: U.pct(emptyName, positions.length), color: '#8c3f16' },
          { label: '缺职位要求', val: emptyReq, text: emptyReq, right: U.pct(emptyReq, positions.length), color: '#8c3f16' },
          { label: '要求短于 60 字', val: shortReq, text: shortReq, right: U.pct(shortReq, positions.length), color: '#9c9284' },
          { label: '缺原始链接', val: noLink, text: noLink, right: U.pct(noLink, positions.length), color: '#9c9284' },
          { label: '缺工作地点', val: noLoc, text: noLoc, right: U.pct(noLoc, positions.length), color: '#9c9284' }
        ]
      }),
      h('p', { style: 'font-size:11.5px;color:var(--muted-2);margin-top:10px', text: '「缺职位要求」和「要求短于 60 字」的岗位，系统很难判断它要什么，通常也认不出能力项。' })
    ]),
    h('div', { class: 'card card-pad' }, [
      h('h3', { style: 'font-size:13.5px;margin-bottom:12px', text: '方向归类分布' }),
      App.charts.bars({
        labelW: 150, valW: 104,
        rows: Object.keys(byDir).sort(function (a, b) { return byDir[b] - byDir[a]; }).map(function (d) {
          var meta = App.state.dict.directions.filter(function (x) { return x.name === d; })[0];
          return { label: d, val: byDir[d], text: byDir[d], right: U.pct(byDir[d], positions.length), color: meta ? meta.color : '#9c9284' };
        })
      })
    ])
  ]));

  if (dups.length) {
    root.appendChild(P.notice('warn', '发现重复 id：<b>' + U.uniq(dups).join(', ') + '</b>。入库时已为重复项追加后缀，两条都会保留。'));
  }
  if (ds.source === 'synthetic') {
    root.appendChild(h('div', { style: 'margin-top:12px' }, [P.notice('info', '这是构造的示例数据集，<b>刻意保留了噪声</b>（缺链接、缺地点、重复 id、短文本），用来演示校验能力。')]));
  }

  root.appendChild(h('div', { class: 'section-title', text: '异常岗位' }));
  var bad = positions.filter(function (p) { return !p.hitCount || (p.flags && (p.flags.dupId || p.flags.shortReq || p.flags.noLink)); }).slice(0, 20);
  root.appendChild(P.table([
    { t: '岗位名称', render: function (p) { return h('div', { class: 'cell-name', text: p.name }); } },
    { t: '方向', render: function (p) { return P.dirChip(p.dir); } },
    { t: '命中项', render: function (p) { return h('span', { class: 'chip ' + (p.hitCount ? 'b' : 'r'), text: p.hitCount + ' 项' }); } },
    { t: '标记', render: function (p) {
      var tags = [];
      if (!p.hitCount) tags.push('未命中');
      if (p.flags && p.flags.dupId) tags.push('重复 id');
      if (p.flags && p.flags.shortReq) tags.push('短文本');
      if (!p.link) tags.push('缺链接');
      return tags.length ? tags.join(' · ') : '—';
    } },
    { t: '要求字数', render: function (p) { return (p.reqText || '').length + ' 字'; } }
  ], bad, { scroll: true, onRow: function (p) { App.views.drawer.open(p.id); }, emptyTitle: '没有异常岗位', emptyDesc: '这份数据看起来很干净。' }));
};

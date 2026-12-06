/* 对拍 / 自检面板 */
App.views.debug = function (root) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  P.crumbs([{ t: '内部' }, { t: '引擎自检' }]);
  root.appendChild(P.pageHead('引擎自检', '把前端引擎重算的结果和既有报告（viz_data.json）的基准值对一遍，红了就说明口径漂了。'));

  var t0 = performance.now();
  var ali = App.data.positionsOfCompany('ali');
  var t1 = performance.now();
  var agg = App.engine.aggregate(ali, ali.length, {});
  var t2 = performance.now();

  var want = [
    ['岗位总数', agg.total, 160],
    ['方向数', agg.dirs.length, 10],
    ['Python 命中数', (agg.reqGlobal.filter(function (r) { return r.name === 'Python'; })[0] || {}).count, 105],
    ['C++ 命中数', (agg.reqGlobal.filter(function (r) { return r.name === 'C++ / C'; })[0] || {}).count, 95],
    ['LLM 命中数', (agg.reqGlobal.filter(function (r) { return r.name === '大模型 / LLM'; })[0] || {}).count, 86],
    ['论文命中数', (agg.reqGlobal.filter(function (r) { return r.name === '论文阅读 / 发表'; })[0] || {}).count, 64],
    ['开源命中数', (agg.reqGlobal.filter(function (r) { return r.name === '开源贡献'; })[0] || {}).count, 63],
    ['Agent 方向 × Python', ((agg.matrix['Agent/智能体'] || {})['lang-python'] || {}).count, 15],
    ['Agent 方向 lift 首项', Math.round((agg.lift['Agent/智能体'][0] || {}).lift * 10) / 10, 45.6]
  ];
  var pass = want.filter(function (x) { return x[1] === x[2]; }).length;

  root.appendChild(h('div', { class: 'q-grid', style: 'margin-bottom:16px' }, [
    h('div', { class: 'q-item' }, [h('b', { class: 'num', style: 'color:' + (pass === want.length ? 'var(--green)' : 'var(--red)'), text: pass + ' / ' + want.length }), h('span', { text: '对拍通过' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', text: (t2 - t1).toFixed(1) + ' ms' }), h('span', { text: '聚合耗时' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', text: agg.dictSize }), h('span', { text: '生效词条' })]),
    h('div', { class: 'q-item' }, [h('b', { class: 'num', text: agg.explainRate + '%' }), h('span', { text: '词典解释率' })])
  ]));

  root.appendChild(P.table([
    { t: '检查项', render: function (r) { return r[0]; } },
    { t: '前端计算', render: function (r) { return h('span', { class: 'num', text: String(r[1]) }); } },
    { t: '基准值', render: function (r) { return h('span', { class: 'num muted', text: String(r[2]) }); } },
    { t: '结果', render: function (r) { return h('span', { class: 'chip ' + (r[1] === r[2] ? 'g' : 'r'), text: r[1] === r[2] ? '通过' : '不一致' }); } }
  ], want));

  var bad = App.state.compiled.bad || [];
  root.appendChild(h('div', { class: 'section-title', text: '词典健康度' }));
  root.appendChild(h('div', { class: 'card card-pad' }, [
    h('div', { style: 'font-size:12.5px;line-height:1.9' }, [
      h('div', { text: '生效词条：' + agg.dictSize + ' / ' + App.state.dict.requirements.length + '　·　方向规则：' + App.state.compiled.rules.length + ' 条' }),
      h('div', { text: '正则编译失败：' + (bad.length ? bad.join('、') : '无') }),
      h('div', { text: '零命中词条：' + (agg.reqGlobal.filter(function (r) { return !r.count; }).map(function (r) { return r.name; }).join('、') || '无') }),
      h('div', { text: '存储：' + App.storage.size() + ' KB · 数据集 ' + App.data.datasets().length + ' 个 · 岗位 ' + App.data.allPositions().length + ' 条' })
    ])
  ]));

  root.appendChild(h('div', { class: 'section-title', text: '渲染耗时' }));
  root.appendChild(h('div', { class: 'card card-pad' }, [
    h('div', { style: 'font-size:12.5px;color:var(--muted)', text: '取样 ' + ali.length + ' 条岗位 + 聚合耗时 ' + (t2 - t1).toFixed(1) + ' ms；滑块拖动用 rAF 节流，每帧最多重算一次。' })
  ]));
};

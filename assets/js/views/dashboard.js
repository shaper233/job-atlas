/* 工作台 */
App.views.dashboard = function (root) {
  var h = App.dom.h, U = App.utils, P = App.parts, C = App.charts;
  var agg = App.compute();
  var sel = App.positionsSel();
  var me = App.state.user;
  var hour = new Date().getHours();
  var hi = hour < 6 ? '凌晨好' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

  P.crumbs([{ t: '工作台' }]);

  root.appendChild(P.pageHead(hi + '，' + (me.profile.nickname || me.username), '当前观测 ' + U.num(agg.total) + ' 个岗位。所有图表都可以一层层点进去，直到看到岗位原文。', [
    h('button', { class: 'btn btn-sm', text: '数据说明', onclick: function () { App.views.aboutModal(); } }),
    App.state.user.role === 'admin'
      ? h('button', { class: 'btn btn-sm btn-primary', text: '上传数据集', onclick: function () { location.hash = '#/data/upload'; } })
      : null
  ]));

  /* KPI */
  var topDir = agg.dirs.slice().sort(function (a, b) { return b.n - a.n; })[0] || { dir: '—', n: 0 };
  var cos = App.data.companies().filter(function (c) {
    return App.data.positionsOfCompany(c.id).length > 0;
  });
  root.appendChild(h('div', { class: 'kpis' }, [
    h('div', { class: 'kpi' }, [h('div', { class: 'lab', text: '观测岗位' }), h('b', { class: 'num', text: U.num(agg.total) }), h('div', { class: 'sub', text: '共 ' + U.num(agg.universe) + ' 个可选，按筛选抽样' })]),
    h('div', { class: 'kpi' }, [h('div', { class: 'lab', text: '覆盖公司' }), h('b', { class: 'num', text: String(cos.length) }), h('div', { class: 'sub', text: cos.map(function (c) { return c.short || c.name; }).join(' · ') })]),
    h('div', { class: 'kpi' }, [h('div', { class: 'lab', text: '方向分类' }), h('b', { class: 'num', text: String(agg.dirs.length) }), h('div', { class: 'sub', text: '最大方向：' + topDir.dir })]),
    h('div', { class: 'kpi' }, [h('div', { class: 'lab', text: '平均要求项数' }), h('b', { class: 'num', text: agg.avgReq.toFixed(1) }), h('div', { class: 'sub', text: '每个岗位平均要求 ' + agg.dictSize + ' 项中的 ' + agg.avgReq.toFixed(1) + ' 项' })])
  ]));

  /* 入口卡 */
  var dirSpark = C.spark(agg.dirs.slice(0, 9).map(function (d) { return d.n; }), 0);
  var topReqs = agg.reqGlobal.slice(0, 4);
  var biggest = agg.dirs.slice().sort(function (a, b) { return b.n - a.n; })[0];
  var lifts = biggest ? (agg.lift[biggest.dir] || []).slice(0, 2) : [];

  var entry1 = h('div', {
    class: 'entry', tabindex: '0', role: 'button',
    onclick: function () { location.hash = '#/analysis/distribution'; },
    onkeydown: function (e) { if (e.key === 'Enter') location.hash = '#/analysis/distribution'; }
  }, [
    h('div', { class: 'no', text: '01' }),
    h('h3', { text: '岗位方向分布' }),
    h('p', { text: '按方向统计岗位数量，看看哪条赛道在招人。点任意方向可以看该方向的岗位清单与要求构成。' }),
    h('div', { class: 'tagline' }, [
      h('span', { class: 'chip b', text: agg.dirs.length + ' 个方向' }),
      h('span', { class: 'chip', text: '最多：' + topDir.dir })
    ]),
    dirSpark,
    h('div', { class: 'go', html: '进入分析 <span>→</span>' })
  ]);

  var entry2 = h('div', {
    class: 'entry', tabindex: '0', role: 'button',
    onclick: function () { location.hash = '#/analysis/capability'; },
    onkeydown: function (e) { if (e.key === 'Enter') location.hash = '#/analysis/capability'; }
  }, [
    h('div', { class: 'no', text: '02' }),
    h('h3', { text: '各岗位通用能力' }),
    h('p', { text: '把招聘要求拆成 ' + agg.dictSize + ' 类能力，看有多少岗位要求它。可以按编程语言、算法、工程基础、学历分组看。' }),
    h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-top:2px' },
      topReqs.map(function (r) {
        return h('div', { style: 'display:grid;grid-template-columns:86px 1fr 46px;gap:8px;align-items:center;font-size:11.5px' }, [
          h('span', { style: 'color:var(--muted);text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', text: r.name }),
          h('div', { style: 'height:6px;background:#f1f3f7;border-radius:4px;overflow:hidden' }, [
            h('div', { style: 'height:100%;width:' + Math.max(3, r.count / agg.reqGlobal[0].count * 100) + '%;background:' + (App.state.dict.groupColors[r.group] || '#b8531a') })
          ]),
          h('span', { class: 'num', style: 'color:var(--ink-2);font-size:11px', text: r.pct + '%' })
        ]);
      })
    ),
    h('div', { class: 'go', html: '进入分析 <span>→</span>' })
  ]);

  var entry3 = h('div', {
    class: 'entry', tabindex: '0', role: 'button',
    onclick: function () { location.hash = '#/analysis/portrait' + (biggest ? '/d/' + biggest.slug : ''); },
    onkeydown: function (e) { if (e.key === 'Enter') location.hash = '#/analysis/portrait'; }
  }, [
    h('div', { class: 'no', text: '03' }),
    h('h3', { text: '逐方向能力画像' }),
    h('p', { text: '同一项能力在不同方向的权重完全不同。这里看每个方向相对全局的高出与低于，找出真正的门槛。' }),
    h('div', { class: 'tagline' }, lifts.length ? lifts.map(function (l) {
      return h('span', { class: 'chip v', text: l.name + ' +' + l.lift.toFixed(1) + ' 个点' });
    }) : [h('span', { class: 'chip', text: '暂无可比数据' })]),
    h('div', { style: 'font-size:11.5px;color:var(--muted-2);margin-top:4px', text: biggest ? '以「' + biggest.dir + '」为例，共 ' + biggest.n + ' 个岗位' : '' }),
    h('div', { class: 'go', html: '进入分析 <span>→</span>' })
  ]);

  root.appendChild(h('div', { class: 'entries' }, [entry1, entry2, entry3]));

  /* 数据状态 */
  var dsList = App.data.selectedDatasets();
  var dsCard = h('div', { class: 'card' }, [
    h('div', { class: 'card-head' }, [h('h3', { text: '当前观测的数据集' }), h('span', { class: 'hint', text: '共 ' + dsList.length + ' 个' })]),
    h('div', { style: 'padding:8px 8px 12px' }, dsList.map(function (d) {
      var co = App.data.companyById(d.companyId);
      return h('div', { class: 'ds-row on' }, [
        h('div', { class: 'ds-icon', html: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>' }),
        h('div', { class: 'ds-main' }, [
          h('b', { text: d.name }),
          h('span', { text: co.name + ' · ' + U.num(d.rows) + ' 条 · ' + (d.source === 'crawl' ? '真实岗位数据' : d.source === 'synthetic' ? '示例数据' : '用户上传') + ' · ' + d.uploadedAt })
        ]),
        d.source === 'synthetic' ? h('span', { class: 'chip chip-demo', text: '示例' }) : h('span', { class: 'chip g', text: '真实' })
      ]);
    })),
    h('div', { style: 'padding:0 16px 14px' }, [
      h('button', { class: 'btn btn-sm', text: '查看全部数据集', onclick: function () { location.hash = '#/data'; } })
    ])
  ]);

  /* 方法闭环 */
  var aiCount = App.state.aiPending || 0;
  var methodCard = h('div', { class: 'card card-pad' }, [
    h('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:10px' }, [
      h('h3', { style: 'font-size:14px', text: '规则打底，大模型补盲区' })
    ]),
    // 一句话说清「系统怎么干的」，实现细节（匹配方式、调用方式）不摆到台面上
    h('p', { style: 'font-size:12.5px;color:var(--muted);line-height:1.85', text: '每条招聘要求先按词库自动归类，立刻能出结果、每条都能解释是怎么归的。实在认不出来的岗位，再让模型读原文、提出「还该补哪一类能力」，你确认后收进词库——下次这类岗位直接就能认出来。' }),
    h('div', { style: 'display:flex;gap:22px;margin-top:16px;flex-wrap:wrap' }, [
      h('div', {}, [h('div', { style: 'font-size:11px;color:var(--muted-2)', text: '每岗平均要求' }), h('b', { class: 'num', style: 'font-size:17px', text: agg.avgReq.toFixed(1) + ' 项' })]),
      h('div', {}, [h('div', { style: 'font-size:11px;color:var(--muted-2)', text: '待采纳建议' }), h('b', { class: 'num', style: 'font-size:17px', text: String(aiCount) + ' 条' })]),
      h('div', {}, [h('div', { style: 'font-size:11px;color:var(--muted-2)' }, [P.term('盲区岗位', '词库几乎认不出它要求什么的岗位，才需要人工或模型补')]), h('b', { class: 'num', style: 'font-size:17px', text: String(window.AI_SUGGESTIONS ? window.AI_SUGGESTIONS.pool.size : 0) + ' 个' })])
    ]),
    h('div', { style: 'margin-top:16px' }, [
      // 直接落到「AI 建议」那一屏，并把工作台记成来源：词典页会出现「返回 工作台」，不用自己找
      h('button', { class: 'btn btn-sm', text: '看看 AI 补了什么', onclick: function () { location.hash = '#/dict' + App.router.buildQuery({ tab: 'ai', from: '/dashboard' }); } })
    ])
  ]);

  root.appendChild(h('div', { class: 'section-title', text: '数据与方法' }));
  root.appendChild(h('div', { class: 'grid-7-5' }, [dsCard, methodCard]));
};

App.views.aboutModal = function () {
  var h = App.dom.h;
  var mask = h('div', { class: 'modal-mask' });
  var close = function () { mask.remove(); };
  mask.appendChild(h('div', { class: 'modal', style: 'max-width:560px' }, [
    h('div', { class: 'modal-h', text: '数据说明' }),
    h('div', { class: 'modal-b', style: 'line-height:1.85' }, [
      h('p', { html: '<b>真实数据</b>：阿里巴巴 2027 届校招 160 条岗位，从 290 条原始岗位里剔除 54 条带硬性门槛的（博士起步 / 顶会论文 / 高影响项目 / 权威竞赛 / 开源核心贡献 / 突出成果），再剔除 76 条只写「优先 / 加分」的。' }),
      h('p', { style: 'margin-top:8px', html: '<b>示例数据</b>：星驰科技 60 条为构造数据，仅用于演示跨公司对比与数据校验，<b>不代表任何真实公司的招聘情况</b>。' }),
      h('p', { style: 'margin-top:8px', html: '<b>百分比怎么算</b>：某项能力的百分比 = 要求它的岗位数 / 当前观测的岗位数；方向内的百分比按该方向的岗位数算；「比整体高几个点」= 方向内百分比 − 全部岗位百分比。拖动抽样滑块时，同一批岗位不会来回跳动。' })
    ]),
    h('div', { class: 'modal-f' }, [h('button', { class: 'btn btn-primary', text: '知道了', onclick: close })])
  ]));
  mask.onclick = function (e) { if (e.target === mask) close(); };
  document.body.appendChild(mask);
};

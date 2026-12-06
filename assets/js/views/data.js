/* 数据集管理 + 上传向导 + 质量报告 */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  var V = App.views;

  /* ---------------- RFC4180 CSV 解析（支持内嵌换行 / 引号转义 / BOM） ---------------- */
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    var rows = [], row = [], cur = '', q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else q = false;
        } else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c === '\r') { /* 忽略 */ }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1 || (r[0] || '').trim(); });
  }

  function decode(buf) {
    var enc = 'utf-8', txt = '';
    try {
      txt = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
    } catch (e) {
      try { txt = new TextDecoder('gb18030').decode(buf); enc = 'gb18030'; }
      catch (e2) { txt = new TextDecoder('utf-8').decode(buf); enc = 'utf-8(lossy)'; }
    }
    return { text: txt, enc: enc };
  }

  var FIELD_DEFS = [
    { k: 'name', t: '岗位名称', need: true, hints: ['岗位名称', 'name', '职位名称', 'positionName', 'title'] },
    { k: 'reqText', t: '职位要求', need: true, hints: ['清洗后职位要求', 'requirement', '职位要求', '岗位要求', 'jobRequirement', '要求'] },
    /* 地点这一列最容易认错：招聘系统里常有「工作地点」和「面试地点」两列，
       而面试地点多半是「远程面试」。所以具体列名要排在 city 这种泛词前面。 */
    { k: 'loc', t: '工作地点', hints: ['工作地点', 'workPlaceName', 'workCity', 'jobCity', 'workLocations', 'city', 'location'] },
    { k: 'biz', t: '事业部 / 业务集团', hints: ['在招业务集团', 'circleNames', '事业部', '部门', 'department'] },
    { k: 'company', t: '公司', hints: ['公司', 'company', 'companyName', '企业'] },
    { k: 'updatedAt', t: '更新时间', hints: ['更新时间', 'modifyTime', 'updateTime', 'publishTime'] },
    { k: 'link', t: '原始链接', hints: ['链接', 'url', 'link', 'positionUrl'] },
    { k: 'id', t: '岗位 ID', hints: ['id', '岗位id', 'jobId', 'positionId'] }
  ];

  function autoMap(headers) {
    var map = {};
    FIELD_DEFS.forEach(function (f) {
      var hit = null;
      f.hints.forEach(function (hint) {
        if (hit) return;
        headers.forEach(function (hd) {
          if (hit) return;
          var a = String(hd).toLowerCase().trim(), b = hint.toLowerCase();
          if (a === b) hit = hd;
        });
        if (!hit) headers.forEach(function (hd) {
          if (hit) return;
          if (String(hd).toLowerCase().indexOf(hint.toLowerCase()) >= 0) hit = hd;
        });
      });
      map[f.k] = hit || '';
    });
    return map;
  }

  function toList(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.filter(Boolean);
    return String(v).split(/\s*[\/、|,]\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  /* ---------------- 主页 ---------------- */
  V.data = function (root) {
    var admin = App.state.user.role === 'admin';
    P.crumbs([{ t: '数据与规则' }, { t: '数据集管理' }]);
    root.appendChild(P.pageHead('数据集管理', '原型阶段所有数据保存在本机浏览器（localStorage）。上传的岗位集会参与全部可视化分析。', [
      admin ? h('button', { class: 'btn btn-sm btn-primary', text: '上传数据集', onclick: function () { location.hash = '#/data/upload'; } }) : null
    ]));

    root.appendChild(h('div', { class: 'grid-3', style: 'margin-bottom:16px' }, [
      h('div', { class: 'q-item' }, [h('b', { class: 'num', text: String(App.data.datasets().length) }), h('span', { text: '数据集' })]),
      h('div', { class: 'q-item' }, [h('b', { class: 'num', text: U.num(App.data.allPositions().length) }), h('span', { text: '岗位总数' })]),
      h('div', { class: 'q-item' }, [h('b', { class: 'num', text: App.storage.size() + ' KB' }), h('span', { text: '本地占用（上限约 3500 KB）' })])
    ]));

    if (!admin) root.appendChild(P.notice('info', '当前是普通用户，只能查看数据集概况；上传、删除、改词典需要管理员权限。'));

    var card = h('div', { class: 'card' });
    App.data.datasets().forEach(function (d) {
      var co = App.data.companyById(d.companyId);
      var isSeed = d.id.indexOf('ali-') === 0 || d.id === 'xc-demo';
      var q = d.quality;
      card.appendChild(h('div', { class: 'ds-row on' }, [
        h('div', { class: 'ds-icon', html: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>' }),
        h('div', { class: 'ds-main' }, [
          h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
            h('b', { text: d.name }),
            d.source === 'synthetic' ? h('span', { class: 'chip chip-demo', text: '示例数据' }) : d.source === 'upload' ? h('span', { class: 'chip t', text: '用户上传' }) : h('span', { class: 'chip g', text: '真实岗位数据' })
          ]),
          h('span', { text: co.name + ' · ' + U.num(d.rows) + ' 条 · ' + d.encoding + ' · ' + d.uploadedAt + (q ? ' · 重复 id ' + q.dupIds.length : '') })
        ]),
        h('div', { class: 'ds-actions' }, [
          admin || isSeed ? h('button', {
            class: 'btn btn-sm', text: '质量报告',
            onclick: function () { location.hash = '#/data/d/' + d.id + '/quality'; }
          }) : null,
          admin && isSeed ? h('button', {
            class: 'btn btn-sm', text: '导出',
            onclick: function () { V.exportCSV(d); }
          }) : null,
          admin && !isSeed ? h('button', {
            class: 'btn btn-sm btn-danger', text: '删除',
            onclick: function () {
              App.ui.confirm('删除数据集', '将移除「' + d.name + '」及其 ' + d.rows + ' 条岗位，不可撤销。', '删除').then(function (ok) {
                if (!ok) return;
                var up = App.data.uploads().filter(function (u) { return u.meta.id !== d.id; });
                App.storage.set('uploads', up);
                App.data.invalidateUploads();
                App.state.positions = App.data.allPositions();
                App.rebuild();
                App.ui.toast('已删除', 'ok');
                App.router.render();
              });
            }
          }) : null
        ])
      ]));
    });
    root.appendChild(card);

    root.appendChild(h('div', { class: 'section-title', text: '支持的格式' }));
    root.appendChild(h('div', { class: 'grid-2' }, [
      h('div', { class: 'card card-pad' }, [
        h('h3', { style: 'font-size:13.5px;margin-bottom:8px', text: '表格文件（.csv，中文列名最好）' }),
        h('p', { style: 'font-size:12px;color:var(--muted);line-height:1.8', text: '至少要有「岗位名称」和「职位要求」两列，其余列有就更好。用 Excel 另存过的话容易丢掉单元格里的换行，建议直接导出原始文件。' })
      ]),
      h('div', { class: 'card card-pad' }, [
        h('h3', { style: 'font-size:13.5px;margin-bottom:8px', text: '原始数据文件（.jsonl，推荐）' }),
        h('p', { style: 'font-size:12px;color:var(--muted);line-height:1.8', text: '每行一条岗位记录，直接沿用抓取时的原始写法即可。地点、事业部这类一条里有多个值的，也能完整保留。' })
      ])
    ]));
  };

  /* 供本地回归测试使用 */
  App.csv = { parse: parseCSV, decode: decode };

  V.exportCSV = function (d) {
    var rows = App.data.allPositions().filter(function (p) { return p.companyId === d.companyId; });
    var head = ['id', '岗位名称', '方向', '工作地点', '业务集团', '更新时间', '命中项数', 'source', '职位要求'];
    var lines = [head.join(',')];
    rows.forEach(function (p) {
      lines.push([p.rawId, p.name, p.dir, (p.loc || []).join(' / '), (p.biz || []).join(' / '), p.updatedAt || '', p.hitCount,
        p.synthetic ? 'synthetic' : 'crawl', p.reqText].map(function (v) {
        v = String(v == null ? '' : v).replace(/"/g, '""');
        return /[",\n]/.test(v) ? '"' + v + '"' : v;
      }).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = h('a', { href: URL.createObjectURL(blob), download: d.name.replace(/[\\/:*?"<>|]/g, '_') + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
    App.ui.toast('已导出 ' + rows.length + ' 条', 'ok');
  };

  /* ---------------- 上传向导 ---------------- */
  var st = { step: 1, fileName: '', raw: [], headers: [], map: {}, enc: '', name: '', company: '我的公司', error: '' };

  V.upload = function (root, route) {
    P.crumbs([{ t: '数据与规则' }, { t: '数据集管理', href: '#/data' }, { t: '上传' }]);
    // 上传向导一旦进来就没有回头路，中途想放弃只能改地址栏
    root.appendChild(P.backBtn(route, '/data'));
    root.appendChild(P.pageHead('上传岗位数据集', '四步：选文件 → 确认列名 → 校验 → 入库。整个处理都在你自己的浏览器里完成，文件不会上传到任何服务器。'));

    var steps = ['选择文件', '确认列名', '校验预览', '确认入库'];
    var bar = h('div', { class: 'steps' });
    steps.forEach(function (t, i) {
      if (i) bar.appendChild(h('div', { class: 'step-line' }));
      bar.appendChild(h('div', { class: 'step ' + (st.step === i + 1 ? 'on' : (st.step > i + 1 ? 'done' : '')) }, [
        h('i', { text: st.step > i + 1 ? '✓' : String(i + 1) }), h('span', { text: t })
      ]));
    });
    root.appendChild(bar);

    var body = h('div', {});
    root.appendChild(body);

    function go(n) { st.step = n; App.router.render(); }

    /* step 1 */
    if (st.step === 1) {
      var drop = h('div', { class: 'drop' }, [
        h('div', { html: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#9c9284" stroke-width="1.4"><path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>' }),
        h('h4', { text: '把数据文件拖到这里（.csv / .jsonl）' }),
        h('p', { text: '也可以点击选择文件 · 单文件建议 < 3 MB' }),
        h('div', { style: 'margin-top:14px' }, [
          h('button', {
            class: 'btn btn-sm btn-primary', text: '选择文件',
            onclick: function () { fileInput.click(); }
          }),
          h('button', {
            class: 'btn btn-sm', style: 'margin-left:8px', text: '载入 236 条示例数据',
            onclick: function () { loadDemo(); }
          })
        ])
      ]);
      var fileInput = h('input', { type: 'file', accept: '.csv,.jsonl,.json,.txt', style: 'display:none' });
      fileInput.onchange = function () { if (fileInput.files[0]) readFile(fileInput.files[0]); };
      drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = function () { drop.classList.remove('over'); };
      drop.ondrop = function (e) {
        e.preventDefault(); drop.classList.remove('over');
        if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
      };
      body.appendChild(drop);
      body.appendChild(fileInput);
      if (st.error) body.appendChild(h('div', { style: 'margin-top:12px' }, [P.notice('err', st.error)]));

      body.appendChild(h('div', { style: 'margin-top:18px' }, [P.notice('info',
        '至少要有<b>岗位名称</b>和<b>职位要求</b>两列。其余列可以按需对应，不认识的列会忽略。')]));
      return;
    }

    /* step 2 */
    if (st.step === 2) {
      var card = h('div', { class: 'card card-pad' }, [
        h('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:12px' }, [
          h('b', { style: 'font-size:13.5px', text: '确认列名' }),
          h('span', { class: 'chip', text: st.fileName }),
          h('span', { class: 'chip', text: st.raw.length + ' 行' }),
          h('span', { class: 'chip', text: st.enc })
        ]),
        h('div', { class: 'map-grid' }, FIELD_DEFS.map(function (f) {
          var sel = h('select', { class: 'select' }, [h('option', { value: '', text: '— 不映射 —' })].concat(st.headers.map(function (hd) {
            return h('option', { value: hd, text: hd, selected: st.map[f.k] === hd });
          })));
          sel.onchange = function () { st.map[f.k] = sel.value; };
          return h('div', { class: 'map-row' }, [
            h('span', { class: 'src' }, [document.createTextNode(f.t), f.need ? h('b', { style: 'color:var(--red)', text: ' *' }) : null]),
            sel
          ]);
        }))
      ]);
      body.appendChild(card);

      body.appendChild(h('div', { class: 'section-title', text: '前 3 行预览' }));
      var previewCols = st.headers.slice(0, 6);
      body.appendChild(P.table(previewCols.map(function (c) {
        return { t: c, render: function (r) { return U.short(String(r[c] == null ? '' : r[c]).replace(/\n/g, ' ⏎ '), 46); } };
      }), st.raw.slice(0, 3)));

      body.appendChild(h('div', { style: 'display:flex;gap:8px;margin-top:18px' }, [
        h('button', { class: 'btn', text: '← 上一步', onclick: function () { go(1); } }),
        h('button', {
          class: 'btn btn-primary', text: '下一步：校验',
          onclick: function () {
            if (!st.map.name || !st.map.reqText) { App.ui.toast('必须映射「岗位名称」与「职位要求」', 'err'); return; }
            go(3);
          }
        })
      ]));
      return;
    }

    /* step 3 / 4 依赖校验结果 */
    var mapped = st.raw.map(function (r, i) {
      return {
        rawId: String(st.map.id ? r[st.map.id] : (i + 1)),
        name: String(st.map.name ? r[st.map.name] : '').trim(),
        reqText: String(st.map.reqText ? r[st.map.reqText] : '').trim(),
        loc: toList(st.map.loc ? r[st.map.loc] : []),
        biz: toList(st.map.biz ? r[st.map.biz] : []),
        updatedAt: String(st.map.updatedAt ? r[st.map.updatedAt] : '').slice(0, 10),
        link: String(st.map.link ? r[st.map.link] : '')
      };
    }).filter(function (r) { return r.name || r.reqText; });

    var ids = {}, dups = [];
    mapped.forEach(function (r) {
      if (ids[r.rawId]) { dups.push(r.rawId); r.dupId = true; }
      ids[r.rawId] = true;
    });
    var emptyName = mapped.filter(function (r) { return !r.name; }).length;
    var emptyReq = mapped.filter(function (r) { return !r.reqText; }).length;
    var shortReq = mapped.filter(function (r) { return r.reqText && r.reqText.length < 60; }).length;
    var avgLen = mapped.length ? Math.round(mapped.reduce(function (s, r) { return s + r.reqText.length; }, 0) / mapped.length) : 0;

    var dirCount = {};
    mapped.forEach(function (r) {
      var c = App.engine.classify(r.name, App.state.compiled);
      r.dir = c.dir;
      dirCount[c.dir] = (dirCount[c.dir] || 0) + 1;
    });
    var noHit = 0;
    mapped.forEach(function (r) { if (!App.engine.match(r.reqText, App.state.compiled).ids.length) noHit++; });

    if (st.step === 3) {
      var warn = [];
      if (emptyName) warn.push(emptyName + ' 行缺岗位名称');
      if (emptyReq) warn.push(emptyReq + ' 行缺职位要求');
      if (dups.length) warn.push(dups.length + ' 个重复 id，入库时自动加后缀');
      if (shortReq) warn.push(shortReq + ' 行要求文本 < 60 字，会进盲区池');
      if (noHit) warn.push(noHit + ' 行没认出任何能力');

      body.appendChild(h('div', { class: 'card card-pad' }, [
        h('div', { class: 'q-grid' }, [
          h('div', { class: 'q-item' }, [h('b', { class: 'num', text: String(mapped.length) }), h('span', { text: '有效行数' })]),
          h('div', { class: 'q-item' }, [h('b', { class: 'num', text: avgLen + ' 字' }), h('span', { text: '平均要求长度' })]),
          h('div', { class: 'q-item' }, [h('b', { class: 'num', text: String(Object.keys(dirCount).length) }), h('span', { text: '覆盖方向数' })]),
          h('div', { class: 'q-item' }, [h('b', { class: 'num', style: 'color:' + (dups.length ? 'var(--red)' : 'var(--green)'), text: String(dups.length) }), h('span', { text: '重复 id' })])
        ]),
        warn.length ? h('div', { style: 'margin-top:14px' }, [P.notice('warn', '校验提示：' + warn.join('；') + '。')]) : h('div', { style: 'margin-top:14px' }, [P.notice('ok', '校验通过，没有发现明显问题。')]),
        h('div', { style: 'margin-top:14px' }, [
          h('div', { style: 'font-size:12px;font-weight:600;margin-bottom:8px', text: '方向归类结果' }),
          App.charts.bars({
            labelW: 150, valW: 96,
            rows: Object.keys(dirCount).sort(function (a, b) { return dirCount[b] - dirCount[a]; }).map(function (d) {
              var meta = App.state.dict.directions.filter(function (x) { return x.name === d; })[0];
              return { label: d, val: dirCount[d], text: dirCount[d], right: U.pct(dirCount[d], mapped.length), color: meta ? meta.color : '#9c9284' };
            })
          })
        ])
      ]));

      body.appendChild(h('div', { style: 'display:flex;gap:8px;margin-top:18px' }, [
        h('button', { class: 'btn', text: '← 上一步', onclick: function () { go(2); } }),
        h('button', { class: 'btn btn-primary', text: '下一步：确认入库', onclick: function () { go(4); } })
      ]));
      return;
    }

    /* step 4 */
    var nameInput = h('input', { class: 'input', value: st.name || (st.fileName.replace(/\.[^.]+$/, '') + ' · 上传'), placeholder: '数据集名称' });
    var coInput = h('input', { class: 'input', value: st.company || '我的公司', placeholder: '公司名称（用于筛选与对比）' });
    nameInput.oninput = function () { st.name = nameInput.value; };
    coInput.oninput = function () { st.company = coInput.value; };

    body.appendChild(h('div', { class: 'card card-pad' }, [
      h('div', { class: 'grid-2' }, [
        h('div', { class: 'field' }, [h('label', { text: '数据集名称' }), nameInput]),
        h('div', { class: 'field' }, [h('label', { text: '公司名称' }), coInput])
      ]),
      P.notice('info', '入库后会立刻参与全部可视化分析，并出现在公司筛选里。' + (dups.length ? ' 检测到重复 id，系统会给重复项追加后缀，不覆盖原记录。' : '')),
      h('div', { style: 'margin-top:16px;display:flex;gap:8px' }, [
        h('button', { class: 'btn', text: '← 上一步', onclick: function () { go(3); } }),
        h('button', {
          class: 'btn btn-primary', text: '确认入库（' + mapped.length + ' 条）',
          onclick: function () { commit(); }
        })
      ])
    ]));

    function commit() {
      var coName = (st.company || '我的公司').trim();
      var coId = 'co-' + U.hash(coName);
      var dsId = 'ds-' + U.hash(coName + st.fileName + Date.now());
      var seen = {};
      var positions = mapped.map(function (r, i) {
        var rid = r.rawId;
        if (seen[rid]) { rid = rid + '-' + (i + 1); }
        seen[rid] = true;
        return {
          id: dsId + ':' + rid, rawId: rid, companyId: coId, name: r.name || '（未命名岗位）',
          dir: r.dir, dirFrom: 'rule', synthetic: false, reqText: r.reqText,
          biz: r.biz, loc: r.loc, updatedAt: r.updatedAt, link: r.link,
          flags: { dupId: !!r.dupId, shortReq: r.reqText.length < 60, noReq: !r.reqText }
        };
      });
      var meta = {
        id: dsId, name: (st.name || '上传数据集'), source: 'upload', companyId: coId, companyName: coName,
        rows: positions.length, uploadedAt: U.date(Date.now()), uploadedBy: App.state.user.username,
        encoding: st.enc, active: true,
        quality: { rows: positions.length, dupIds: dups, emptyName: emptyName, emptyReq: emptyReq, shortReq: shortReq, avgReqChars: avgLen, noHit: noHit, byDirection: dirCount }
      };
      /* 先拷一份再改：直接 push 到 App.data.uploads() 的缓存数组上，
         万一下面写盘失败（配额满），内存里就多出一条根本没存进去的数据集。 */
      var ups = App.data.uploads().slice();
      ups.push({ meta: meta, positions: positions });
      var est = JSON.stringify(ups).length;
      if (est > 3.5 * 1024 * 1024) {
        App.ui.toast('数据超过本地存储上限（约 3.5MB），请拆分后再传', 'err');
        return;
      }
      if (!App.storage.set('uploads', ups)) { App.ui.toast('写入失败，可能是存储已满', 'err'); return; }
      App.data.invalidateUploads();          // 让取数重新从刚写进去的那份读
      App.state.positions = App.data.allPositions();
      App.rebuild();
      st = { step: 1, fileName: '', raw: [], headers: [], map: {}, enc: '', name: '', company: '我的公司', error: '' };
      App.ui.toast('已入库 ' + positions.length + ' 条岗位', 'ok');
      App.router.go('#/data');
    }

    function readFile(file) {
      st.fileName = file.name;
      st.error = '';
      var isJSONL = /\.(jsonl|json|txt)$/i.test(file.name);
      var fr = new FileReader();
      fr.onload = function () {
        var buf = fr.result;
        var d = decode(buf);
        st.enc = d.enc;
        try {
          if (isJSONL) {
            var objs = d.text.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return JSON.parse(l); });
            st.headers = [];
            var keys = {};
            objs.forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = true; }); });
            st.headers = Object.keys(keys);
            st.raw = objs.map(function (o) {
              var row = {};
              st.headers.forEach(function (k) { row[k] = Array.isArray(o[k]) ? o[k].join(' / ') : o[k]; });
              return row;
            });
            st.map = autoMap(st.headers);
          } else {
            var rows = parseCSV(d.text);
            if (rows.length < 2) throw new Error('文件里没有数据行');
            st.headers = rows[0].map(function (x) { return String(x).trim(); });
            st.raw = rows.slice(1).map(function (cells) {
              var o = {};
              st.headers.forEach(function (hd, i) { o[hd] = cells[i] == null ? '' : cells[i]; });
              return o;
            });
            st.map = autoMap(st.headers);
          }
          if (!st.raw.length) throw new Error('没有解析到数据行');
          st.step = 2;              // 解析成功 → 进入字段映射
          App.router.render();
        } catch (e) {
          st.error = '解析失败：' + e.message + '。CSV 请确认是 UTF-8 编码且首行是表头。';
          App.router.render();
        }
      };
      fr.readAsArrayBuffer(file);
    }

    function loadDemo() {
      st.fileName = '岗位信息-有硬性门槛为加分.csv';
      st.error = '';
      // 用内置的真实 236 条做一次“上传”演示：从已加载的示例数据集复制
      var demo = window.JOB_DATA.positions.filter(function (p) { return p.companyId === 'ali'; });
      st.headers = ['id', '岗位名称', '工作地点', '在招业务集团', '更新时间', '清洗后职位要求', '链接'];
      st.raw = demo.map(function (p) {
        return {
          id: p.rawId, 岗位名称: p.name, 工作地点: (p.loc || []).join(' / '),
          在招业务集团: (p.biz || []).join(' / '), 更新时间: p.updatedAt, 清洗后职位要求: p.reqText, 链接: p.link
        };
      });
      st.map = autoMap(st.headers);
      st.enc = 'utf-8-sig';
      st.name = '阿里 2027 届 · 上传演示';
      st.company = '阿里巴巴集团';
      st.step = 2;
      App.router.render();
    }
  };
})(window.App);

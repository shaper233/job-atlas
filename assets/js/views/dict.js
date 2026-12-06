/* 词典与规则管理（含 AI 候选采纳） */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  var V = App.views;
  var tab = 'req';
  var query = '';
  var showDisabled = false;
  var testText = '';

  function aggCounts() {
    var agg = App.compute(), map = {};
    agg.reqGlobal.forEach(function (r) { map[r.id] = r; });
    return map;
  }

  function modalForm(opts) {
    var mask = h('div', { class: 'modal-mask' });
    var nameI = h('input', { class: 'input', value: opts.name || '', placeholder: '如 向量检索' });
    var groupS = h('select', { class: 'select' }, App.state.dict.groups.map(function (g) {
      return h('option', { value: g, text: g, selected: g === (opts.group || '算法与模型') });
    }));
    var patI = h('input', { class: 'input mono', style: 'font-size:12px', value: opts.pattern || '', placeholder: '正则，如 向量(数据库|检索)|faiss' });
    var noteI = h('input', { class: 'input', value: opts.note || '', placeholder: '口径说明（可选）' });
    var msg = h('div', { class: 'form-msg' });
    var save = h('button', { class: 'btn btn-primary', text: '保存' });
    function close() { mask.remove(); }
    save.onclick = function () {
      var pat = patI.value.trim(), nm = nameI.value.trim();
      if (!nm) { msg.className = 'form-msg err'; msg.textContent = '请填写名称'; return; }
      if (!pat) { msg.className = 'form-msg err'; msg.textContent = '请填写正则'; return; }
      try { new RegExp(App.engine.jsPattern(pat), 'i'); }
      catch (e) { msg.className = 'form-msg err'; msg.textContent = '正则不合法：' + e.message; return; }
      opts.onSave({ name: nm, group: groupS.value, pattern: pat, note: noteI.value });
      close();
    };
    mask.appendChild(h('div', { class: 'modal', style: 'max-width:520px' }, [
      h('div', { class: 'modal-h', text: opts.title || '新增能力词条' }),
      h('div', { class: 'modal-b' }, [
        h('div', { class: 'field' }, [h('label', { text: '展示名' }), nameI]),
        h('div', { class: 'field' }, [h('label', { text: '所属大类' }), groupS]),
        h('div', { class: 'field' }, [h('label', { text: '匹配正则（不区分大小写）' }), patI]),
        h('div', { class: 'field' }, [h('label', { text: '口径说明' }), noteI]),
        msg
      ]),
      h('div', { class: 'modal-f' }, [h('button', { class: 'btn', text: '取消', onclick: close }), save])
    ]));
    mask.onclick = function (e) { if (e.target === mask) close(); };
    document.body.appendChild(mask);
    nameI.focus();
  }

  /* tab 也写进 URL（#/dict?tab=ai）。
     以前 tab 只存在内存里，「去看词典」跳一下之后用户得自己找回 AI 建议那一屏，
     浏览器后退也退不回来。写进 hash 之后：后退可用、能收藏、能原路返回。 */
  function decodeSafe(s) {
    try { return decodeURIComponent(String(s || '')); } catch (e) { return String(s || ''); }
  }
  function goTab(t, fromHere) {
    var cur = (App.state.route && App.state.route.query) || {};
    var from = fromHere || cur.from || '';
    var extra = { tab: t };
    // 回到「来源那一屏」本身时不再记 from，否则会冒出一个指向自己的返回按钮
    if (from && decodeSafe(from).indexOf('tab=' + t) >= 0) extra.from = '';
    else if (from) extra.from = from;   // 显式带上来源，buildQuery 见 'from' 在 extra 里就不再自动补，避免重复
    var hash = '#/dict' + App.router.buildQuery(extra);
    if (location.hash === hash) App.router.render();
    else location.hash = hash;   // 走 hashchange → render，浏览器历史里多一条，后退能回上一屏
  }

  V.dict = function (root, route) {
    var q = (route && route.query) || {};
    if (q.tab === 'req' || q.tab === 'rule' || q.tab === 'ai' || q.tab === 'tester') tab = q.tab;

    var dict = App.state.dict, agg = App.compute(), counts = aggCounts();
    var ai = window.AI_SUGGESTIONS;
    var pending = ai ? ai.items.filter(function (it) {
      return !dict.requirements.some(function (r) { return r.id === it.id; });
    }) : [];

    P.crumbs([{ t: '数据与规则' }, { t: '词典与规则' }]);
    // 带来源进来才有返回按钮；从侧栏直接点进来没有「上一屏」，就不摆一个假的返回
    if (q.from) root.appendChild(P.backBtn(route, '/dashboard'));
    // 描述收进标题的浮动解释，标题下面保持干净
    root.appendChild(P.pageHead('词典与规则', '', [
      h('button', { class: 'btn btn-sm', text: '恢复默认', onclick: function () {
        App.ui.confirm('恢复默认词典', '将丢弃所有自定义内容，恢复为内置的 ' + App.state.dict.requirements.length + ' 项。', '恢复').then(function (ok) {
          if (!ok) return;
          App.storage.del('dict');
          App.state.dict = App.data.loadDict();
          App.rebuild();
          App.ui.toast('已恢复默认词典', 'ok');
          App.router.render();
        });
      } })
    ], {
      tip: '系统的规则库：' + dict.requirements.length + ' 类能力 + ' + dict.directionRules.length + ' 条方向判断规则。这里改动会立刻影响全站图表。'
    }));

    root.appendChild(h('div', { class: 'dict-tabs' }, [
      h('button', { class: 'dict-tab' + (tab === 'req' ? ' on' : ''), text: '能力词典（' + dict.requirements.length + '）', onclick: function () { goTab('req'); } }),
      h('button', { class: 'dict-tab' + (tab === 'rule' ? ' on' : ''), text: '方向规则（' + dict.directionRules.length + '）', onclick: function () { goTab('rule'); } }),
      h('button', { class: 'dict-tab' + (tab === 'ai' ? ' on' : ''), text: 'AI 建议（' + pending.length + '）', onclick: function () { goTab('ai'); } }),
      h('button', { class: 'dict-tab' + (tab === 'tester' ? ' on' : ''), text: '试一试', onclick: function () { goTab('tester'); } })
    ]));

    /* ---------------- 能力词典 ---------------- */
    if (tab === 'req') {
      var search = h('input', { class: 'input', style: 'max-width:240px', placeholder: '搜索能力名称或关键词…', value: query });
      search.oninput = function () { query = search.value; App.router.render(); setTimeout(function () { var el = document.querySelector('.dict-search input'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0); };
      var toggle = h('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)' }, [
        h('input', { type: 'checkbox', checked: showDisabled ? 'checked' : null, onchange: function (e) { showDisabled = e.target.checked; App.router.render(); } }),
        h('span', { text: '显示已停用' })
      ]);
      root.appendChild(h('div', { class: 'dict-search', style: 'display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap' }, [
        search, toggle,
        h('span', { style: 'margin-left:auto;font-size:11.5px;color:var(--muted-2)', text: '计数按当前观测的 ' + agg.total + ' 个岗位统计' }),
        h('button', { class: 'btn btn-sm btn-primary', text: '+ 新增词条', onclick: function () {
          modalForm({
            title: '新增能力词条', group: '算法与模型',
            onSave: function (data) {
              dict.requirements.push({ id: 'usr-' + U.hash(data.name + Date.now()), name: data.name, group: data.group, pattern: data.pattern, note: data.note, enabled: true, builtin: false });
              App.saveDict();
              App.ui.toast('已新增「' + data.name + '」', 'ok');
              App.router.render();
            }
          });
        } })
      ]));

      dict.groups.forEach(function (g) {
        var items = dict.requirements.filter(function (r) {
          if (r.group !== g) return false;
          if (!showDisabled && !r.enabled) return false;
          if (query && (r.name + ' ' + r.pattern).toLowerCase().indexOf(query.toLowerCase()) < 0) return false;
          return true;
        });
        if (!items.length) return;
        var gc = (dict.groupColors || {})[g] || '#b8531a';
        var body = h('div', { style: 'padding:4px 12px 12px' }, items.map(function (r) {
          var c = counts[r.id] || { count: 0, pct: 0 };
          var sw = h('input', { type: 'checkbox', checked: r.enabled ? 'checked' : null, style: 'accent-color:var(--blue)' });
          sw.onchange = function () {
            r.enabled = sw.checked;
            App.saveDict();
            App.ui.toast((r.enabled ? '已启用' : '已停用') + '「' + r.name + '」', 'ok');
            App.router.render();
          };
          return h('div', { class: 'req-row', style: r.enabled ? '' : 'opacity:.5' }, [
            h('div', { class: 'name' }, [
              h('i', { class: 'dot', style: 'background:' + gc }),
              h('span', { text: r.name }),
              r.builtin ? null : h('span', { class: 'chip v', text: '自定义' })
            ]),
            h('div', { class: 'pat', title: '招聘要求里出现这些词，就给这个岗位记一次' }, [
              h('span', { class: 'pat-human', text: U.humanPattern(r.pattern, r.name) })
            ]),
            h('div', { class: 'cnt num', title: '当前观测下命中岗位数', text: c.count + ' · ' + c.pct + '%' }),
            h('div', { style: 'display:flex;gap:4px;justify-content:flex-end' }, [
              sw,
              h('button', {
                class: 'icon-btn', title: '编辑', style: 'width:26px;height:26px', html: '✎',
                onclick: function () {
                  modalForm({
                    title: '编辑「' + r.name + '」', name: r.name, group: r.group, pattern: r.pattern, note: r.note,
                    onSave: function (data) {
                      r.name = data.name; r.group = data.group; r.pattern = data.pattern; r.note = data.note;
                      App.saveDict(); App.ui.toast('已保存', 'ok'); App.router.render();
                    }
                  });
                }
              }),
              h('button', {
                class: 'icon-btn', title: '删除', style: 'width:26px;height:26px', html: '✕',
                onclick: function () {
                  App.ui.confirm('删除词条', '删除「' + r.name + '」后，相关统计会立刻消失。', '删除').then(function (ok) {
                    if (!ok) return;
                    dict.requirements = dict.requirements.filter(function (x) { return x.id !== r.id; });
                    App.saveDict(); App.ui.toast('已删除', 'ok'); App.router.render();
                  });
                }
              })
            ])
          ]);
        }));
        root.appendChild(h('div', { class: 'card', style: 'margin-bottom:12px' }, [
          h('div', { class: 'card-head', style: 'padding:12px 18px 6px' }, [
            h('h3', { style: 'display:flex;align-items:center;gap:8px' }, [h('i', { class: 'dot', style: 'background:' + gc }), g]),
            h('span', { class: 'hint', text: items.length + ' 项' })
          ]),
          // 列头：中间那列说的是「什么样的话会被认成这项能力」
          h('div', { class: 'req-row req-head' }, [
            h('span', { text: '能力项' }),
            h('span', { text: '招聘要求里出现这些词就算' }),
            h('span', { text: '命中岗位' }),
            h('span', {})
          ]),
          body
        ]));
      });
      return;
    }

    /* ---------------- 试一试：粘一段 JD ----------------
       以前挂在「能力词典」页尾，得一路滚到底才发现有这个功能；
       现在和另外几个模块并列成一个 tab，位置固定、随时能找到。 */
    if (tab === 'tester') {
      root.appendChild(h('p', { style: 'font-size:12.5px;color:var(--muted);margin-bottom:16px;line-height:1.75', text: '把一段真实的招聘要求粘进来，看系统能认出哪几项能力。' }));
      var out = h('div', { class: 'tester' });
      var chips = h('div', { style: 'display:flex;gap:5px;flex-wrap:wrap;margin-top:10px' });
      var ta = h('textarea', {
        class: 'textarea', placeholder: '把一段招聘要求粘到这里…',
        style: 'min-height:150px;font-size:12.5px;line-height:1.9', text: testText
      });
      function run() {
        testText = ta.value;
        App.dom.clear(out); App.dom.clear(chips);
        if (!testText.trim()) { out.textContent = '（粘贴一段招聘要求试试）'; return; }
        var marks = App.engine.ranges(testText, App.state.compiled);
        var html = '', cur = 0;
        marks.forEach(function (m) {
          if (m.start < cur) return;
          html += U.esc(testText.slice(cur, m.start)) + '<mark>' + U.esc(testText.slice(m.start, m.end)) + '</mark>';
          cur = m.end;
        });
        html += U.esc(testText.slice(cur));
        out.innerHTML = html;
        var ids = {};
        marks.forEach(function (m) { ids[m.name] = true; });
        var keys = Object.keys(ids);
        chips.appendChild(h('span', { style: 'font-size:11.5px;color:var(--muted)', text: '认出 ' + keys.length + ' 项：' }));
        keys.forEach(function (k) { chips.appendChild(h('span', { class: 'chip', text: k })); });
        if (!keys.length) chips.appendChild(h('span', { class: 'chip o', text: '一项都没认出来，可能词库还没覆盖到这段要求' }));
      }
      ta.oninput = run;
      run();
      root.appendChild(h('div', { class: 'grid-2' }, [
        h('div', { class: 'card card-pad' }, [
          h('h3', { style: 'font-size:12.5px;margin-bottom:8px', text: '招聘要求原文' }), ta,
          h('div', { style: 'margin-top:10px;display:flex;gap:8px' }, [
            h('button', {
              class: 'btn btn-sm', text: '载入一条示例',
              onclick: function () {
                ta.value = '岗位职责：负责大模型应用的效果优化与线上稳定性。\n任职要求：1. 熟悉 Python，了解 PyTorch 训练流程；2. 有 RAG 或 Agent 工程经验优先；3. 了解向量检索与提示词设计；4. 计算机、软件工程相关专业本科及以上。';
                run();
              }
            }),
            h('button', { class: 'btn btn-sm', text: '清空', onclick: function () { ta.value = ''; run(); } })
          ])
        ]),
        h('div', { class: 'card card-pad' }, [
          h('h3', { style: 'font-size:12.5px;margin-bottom:8px', text: '认出结果（黄色标出的就是被认出的能力）' }), out, chips
        ])
      ]));
      root.appendChild(h('div', { style: 'margin-top:16px' }, [P.notice('info',
        '同一个岗位里，同一项要求只记一次；像「用LLM」这种中英文挨着写的也能认出来，不会漏掉。')]));
      return;
    }

    /* ---------------- 方向规则 ---------------- */
    if (tab === 'rule') {
      /* 这一页先让人看懂「这个方向凭什么归到这儿」，写规则的部分收在「编辑匹配词」后面。
         以前一进来就是一片正则文本框，非技术用户根本不知道自己在看什么。 */
      root.appendChild(h('p', { style: 'font-size:12.5px;color:var(--muted);margin-bottom:16px;line-height:1.75', text: '一份岗位按下面的顺序逐条比对，先对上的就归到那个方向。' }));
      dict.directionRules.forEach(function (r, idx) {
        var meta = dict.directions.filter(function (d) { return d.name === r.direction; })[0] || { color: '#c9c1b3', slug: '' };
        var n = App.data.allPositions().filter(function (p) { return p.dir === r.direction; }).length;
        var human = (r.patterns || []).map(function (p) { return U.humanPattern(p, p); }).join('  /  ');
        var ta = h('textarea', { class: 'textarea', style: 'font-family:var(--mono);font-size:11.5px;min-height:64px', rows: Math.max(3, (r.patterns || []).length), text: (r.patterns || []).join('\n') });
        var saveBtn = h('button', { class: 'btn btn-sm', text: '保存', disabled: 'disabled' });
        ta.oninput = function () { saveBtn.removeAttribute('disabled'); };
        saveBtn.onclick = function () {
          r.patterns = ta.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
          App.saveDict(); saveBtn.setAttribute('disabled', 'disabled');
          App.ui.toast('已保存「' + r.direction + '」的匹配词', 'ok');
          App.router.render();
        };
        var sw = h('input', { type: 'checkbox', checked: r.enabled ? 'checked' : null, style: 'accent-color:var(--ink)' });
        sw.onchange = function () { r.enabled = sw.checked; App.saveDict(); App.router.render(); };
        var editor = h('div', { class: 'rule-editor' }, [
          ta,
          h('p', { style: 'font-size:11px;color:var(--muted-2);margin-top:6px', text: '一行写一个匹配词；写成 甲|乙 表示两个都算。留空表示这个方向不靠关键词判断（只作为兜底）。' }),
          h('div', { style: 'margin-top:8px' }, [saveBtn])
        ]);
        var editBtn = h('button', { class: 'btn btn-sm', text: '编辑匹配词' });
        editBtn.onclick = function () {
          var open = editor.classList.toggle('open');
          editBtn.textContent = open ? '收起' : '编辑匹配词';
        };
        root.appendChild(h('div', { class: 'card card-pad', style: 'margin-bottom:10px' }, [
          h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [
            h('span', { class: 'chip term plain', 'data-tip': '匹配按顺序一条条试，先对上的先归类；全都对不上，就落到「应用开发与平台工程」。这条排在第 ' + (idx + 1) + ' 位。', text: '优先级 ' + (idx + 1) }),
            h('i', { class: 'dot', style: 'background:' + meta.color }),
            h('b', { style: 'font-size:13.5px', text: r.direction }),
            h('span', { style: 'font-size:11.5px;color:var(--muted-2)', text: n + ' 个岗位归到这里' }),
            h('div', { style: 'margin-left:auto;display:flex;align-items:center;gap:12px' }, [
              h('label', { style: 'display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--muted)', title: '关掉后这条规则不参与归类' }, [sw, document.createTextNode('参与归类')]),
              editBtn
            ])
          ]),
          h('div', { style: 'font-size:12px;color:var(--muted);margin-top:8px;line-height:1.8' }, [
            h('b', { style: 'color:var(--ink-2)', text: '认这些词：' }),
            document.createTextNode(human || '（无，只作为兜底）')
          ]),
          editor
        ]));
      });

      /* 个别岗位名单独指定方向：以前是纯文本，用户问「这模块怎么没有交互」。
         现在每一项可以撤销，也可以新增一条。 */
      var ovs = dict.overrides || (dict.overrides = {});
      var ovKeys = Object.keys(ovs);
      var listWrap = h('div', {});
      function paintOv() {
        App.dom.clear(listWrap);
        ovKeys = Object.keys(ovs);
        if (!ovKeys.length) {
          listWrap.appendChild(h('div', { style: 'font-size:12px;color:var(--muted-2);padding:6px 0', text: '暂无。所有岗位都按上面的规则归类。' }));
          return;
        }
        ovKeys.forEach(function (k) {
          listWrap.appendChild(h('div', { class: 'ov-row' }, [
            h('span', { class: 'ov-name', text: k }),
            h('span', { class: 'ov-arrow', text: '→' }),
            h('span', { class: 'ov-dir', text: ovs[k] }),
            h('button', {
              class: 'btn btn-sm', text: '撤销', title: '撤销后，这个岗位名重新按上面的规则归类',
              onclick: function () {
                delete ovs[k]; App.saveDict(); paintOv();
                App.ui.toast('已撤销「' + k + '」的指定', 'ok');
              }
            })
          ]));
        });
      }
      paintOv();
      var nameI = h('input', { class: 'input', placeholder: '岗位名称，如 预训练数据工程师', style: 'max-width:280px' });
      var dirS = h('select', { class: 'select', style: 'max-width:200px' }, dict.directions.map(function (d) {
        return h('option', { value: d.name, text: d.name });
      }));
      var addBtn = h('button', { class: 'btn btn-sm btn-primary', text: '指定' });
      addBtn.onclick = function () {
        var nm = nameI.value.trim();
        if (!nm) { App.ui.toast('先填岗位名称', 'err'); return; }
        ovs[nm] = dirS.value;
        App.saveDict(); nameI.value = ''; paintOv();
        App.ui.toast('已把「' + nm + '」指定到 ' + dirS.value, 'ok');
      };
      root.appendChild(h('div', { class: 'card card-pad', style: 'margin-top:18px' }, [
        h('h3', { style: 'font-size:13.5px;margin-bottom:6px', text: '个别岗位名单独指定方向（' + ovKeys.length + '）' }),
        h('p', { style: 'font-size:12px;color:var(--muted);line-height:1.75', text: '光看名字判断方向偶尔会错——比如「预训练数据工程师」容易被"数据"这个词抢走。这里指定过的岗位名，优先级高于上面的规则。' }),
        h('div', { style: 'margin:14px 0' }, [listWrap]),
        h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line-2);padding-top:14px' }, [nameI, dirS, addBtn])
      ]));
      return;
    }

    /* ---------------- AI 建议 ---------------- */
    if (tab === 'ai') {
      if (!ai) { root.appendChild(P.empty('没有 AI 候选数据', '构建时未生成 ai-suggestions.js。')); return; }
      var blindNow = App.data.allPositions().filter(function (p) { return p.companyId === 'ali' && p.hitCount <= ai.threshold; }).length;
      var gainSet = {};
      pending.forEach(function (it) {
        var re = null;
        try { re = new RegExp(App.engine.jsPattern(it.pattern), 'i'); } catch (e) { return; }
        App.data.allPositions().forEach(function (p) {
          if (p.companyId === 'ali' && p.hitCount <= ai.threshold && re.test(p.reqText)) gainSet[p.id] = true;
        });
      });
      var gain = Object.keys(gainSet).length;

      root.appendChild(h('div', { class: 'card card-pad', style: 'margin-bottom:16px' }, [
        h('div', { style: 'display:flex;align-items:flex-start;gap:24px;flex-wrap:wrap' }, [
          h('div', { style: 'flex:1;min-width:260px' }, [
            // 大段说明收进浮动提示：光标停在标题上才展开，页面先干干净净
            h('div', { style: 'font-size:14px;font-weight:600' }, [P.term('盲区补全建议', '有些岗位的原文，现有词条几乎认不出它要求什么。这里列出的是读过原文后提议补充的能力项，每条都附了原文依据；采纳后写进词库，下次这类岗位就能直接认出来。')]),
            h('div', { style: 'display:flex;gap:28px;margin-top:14px;flex-wrap:wrap;font-size:11.5px;color:var(--muted)' }, [
              h('div', {}, [P.term('盲区池', '现有的能力词条几乎没认出要求的岗位，才被单独挑出来'),
                h('b', { class: 'num', style: 'color:var(--ink)', text: ' ' + ai.pool.size + ' 个' })]),
              h('div', {}, [P.term('当前剩余', '采纳一部分建议后，盲区池里还剩多少个岗位没被认出来'),
                h('b', { class: 'num', style: 'color:var(--ink)', text: ' ' + blindNow + ' 个' })]),
              h('div', {}, [P.term('预计可补', '如果把这些建议全部采纳，大约能多认出多少个盲区岗位'),
                h('b', { class: 'num', style: 'color:var(--ink)', text: ' ' + gain + ' 个' })]),
              h('div', {}, [P.term('待采纳', '模型提出来、还没写进词库的候选'),
                h('b', { class: 'num', style: 'color:var(--ink)', text: ' ' + pending.length + ' 条' })])
            ]),
            h('div', { style: 'margin-top:18px;display:flex;gap:8px' }, [
              h('button', { class: 'btn btn-sm btn-primary', text: '全部采纳（' + pending.length + '）', onclick: function () {
                pending.forEach(function (it) {
                  dict.requirements.push({ id: it.id, name: it.name, group: it.group, pattern: it.pattern, note: 'AI 采纳：' + it.reason, enabled: true, builtin: false });
                });
                App.saveDict();
                var left = App.data.allPositions().filter(function (p) { return p.companyId === 'ali' && p.hitCount <= ai.threshold; }).length;
                App.ui.toast('已采纳 ' + pending.length + ' 条，盲区岗位 ' + blindNow + ' → ' + left + ' 个', 'ok');
                App.router.render();
              } }),
              h('button', { class: 'btn btn-sm', text: '去看词典', title: '去能力词典看这批建议采纳后新增的词条；看完可以一键回到这一屏', onclick: function () { goTab('req', '/dict?tab=ai'); } })
            ])
          ]),
          h('div', { style: 'border-left:1px solid var(--line);padding-left:22px;min-width:250px;max-width:340px' }, [
            h('div', { class: 'ai-lab', text: '这些建议是怎么来的' }),
            // 每步单独一个 div：字符串数组丢进 h() 会连成一整行
            h('div', { style: 'font-size:11.5px;color:var(--muted);line-height:2.05;margin-top:8px' },
      ['① 先把每个岗位的要求扫一遍，认得出的直接归类',
        '② 几乎什么都没认出来的岗位，单独挑出来',
        '③ 让模型读这些岗位的原文，提出「还该补哪一类能力」',
        '④ 你觉得有道理就采纳，写进词库',
        '⑤ 下次这类岗位就能直接认出来，不用再问模型'].map(function (t) { return h('div', { text: t }); }))
          ])
        ])
      ]));

      if (!pending.length) {
        root.appendChild(P.empty('候选都已采纳', '可以回到能力词典看看新增词条的效果。', '查看能力词典', function () { goTab('req', '/dict?tab=ai'); }));
      }
      root.appendChild(h('div', { class: 'grid-auto' }, pending.map(function (it) {
        return h('div', { class: 'ai-card' }, [
          h('div', { class: 'top-line' }, [
            h('span', { class: 'ai-tag', text: '建议新增' }),
            h('span', { class: 'chip', text: it.group }),
            h('span', { class: 'chip', text: '覆盖 ' + it.affected + ' 个岗位' }),
            it.blindAffected ? h('span', {
              class: 'chip term plain',
              'data-tip': '盲区岗位：现有词条几乎认不出它要求什么，只能靠人工或模型补。这条建议能用上 ' + it.blindAffected + ' 个这样的岗位。',
              text: '盲区 ' + it.blindAffected
            }) : null
          ]),
          // 名称单独占一行：和上面那排标签挤在一行时，会被压成一字一行
          h('b', { class: 'ai-name', text: it.name }),
          h('div', { class: 'why' }, [h('b', { class: 'why-k', text: '推荐理由：' }), h('span', { text: it.reason })]),
          it.evidence && it.evidence.length ? h('div', { class: 'ev' }, [
            h('div', { style: 'margin-bottom:4px' }, [
              h('b', { style: 'color:var(--ink-2)', text: '岗位原文：' }),
              h('span', { style: 'color:var(--muted-2)', text: it.evidence[0].name })
            ]),
            h('div', { text: '「' + it.evidence[0].text + '」' })
          ]) : null,
          h('div', { class: 'foot' }, [
            h('button', {
              class: 'btn btn-sm btn-primary', text: '采纳',
              onclick: function () {
                dict.requirements.push({ id: it.id, name: it.name, group: it.group, pattern: it.pattern, note: 'AI 采纳：' + it.reason, enabled: true, builtin: false });
                App.saveDict();
                App.ui.toast('已采纳「' + it.name + '」', 'ok');
                App.router.render();
              }
            }),
            h('button', {
              class: 'btn btn-sm', text: '拿这段原文试一下', title: '把这段岗位原文带到「试一试」，看现在能认出哪几项能力',
              onclick: function () {
                testText = (it.evidence && it.evidence[0] ? it.evidence[0].text : '') + '\n';
                goTab('tester', '/dict?tab=ai');
              }
            }),
            h('span', { style: 'margin-left:auto;font-size:10.5px;color:var(--muted-2)', text: it.id })
          ])
        ]);
      })));
      return;
    }
  };
})(window.App);

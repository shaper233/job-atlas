/* 岗位详情抽屉 */
(function (App) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  var V = App.views;
  var Vd = V.drawer = {};
  var lastFocus = null;

  function basePath() {
    return (location.hash || '').replace(/\?.*$/, '').replace(/\/p\/[^\/]+$/, '');
  }

  /* 把用户选中的一段话变成一个能用的匹配词：
     只转义正则元字符，不再要求用户懂正则 —— 他选中的是「打断机制」，那就匹配「打断机制」。 */
  function escRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function wordsToPattern(s) {
    return String(s).split(/[、,，\/;；\s]+/).map(function (x) { return x.trim(); })
      .filter(Boolean).map(escRe).join('|');
  }
  /* 猜所属大类：猜错的成本只是归组不理想，用户可以自己改；不猜的话每次都要在一堆组里找 */
  function guessGroup(s) {
    var low = String(s).toLowerCase();
    if (/(python|java|c\+\+|c#|golang|go\b|typescript|javascript|sql|rust|scala|kotlin)/.test(low)) return '编程语言';
    if (/本科|硕士|博士|学历|学位|专业/.test(s)) return '学历专业';
    if (/算法|模型|训练|推理|对齐|rag|agent|llm|transformer|多模态|量化|强化学习|注意力/.test(low)) return '算法与模型';
    return '工程基础';
  }

  Vd.open = function (pid) {
    var route = App.state.route || {};
    if (route.params.pid !== pid) {
      location.hash = basePath() + '/p/' + encodeURIComponent(pid) + App.router.buildQuery();
      return;
    }
    var p = null;
    App.data.allPositions().forEach(function (x) { if (x.id === pid) p = x; });
    var old = document.getElementById('drawerMask');
    if (old) old.remove();
    if (!p) { App.ui.toast('该岗位不在当前数据集中', 'err'); return; }
    lastFocus = document.activeElement;

    var co = App.data.companyById(p.companyId);
    var ds = App.data.datasetOf(p.companyId);
    var groups = App.state.dict.groups;
    var lvMap = p.hitLevel || {};
    // 新增能力改的是全站词典，只有管理员能改（和「词典与规则」页同一道门）
    var canEdit = App.state.user && App.state.user.role === 'admin';

    function groupOf(name) {
      var gi = 2;
      App.state.compiled.reqs.forEach(function (r) { if (r.name === name) gi = r.gi; });
      return gi;
    }

    var marks = App.engine.ranges(p.reqText, App.state.compiled);
    var html = '', cursor = 0;
    marks.forEach(function (m) {
      if (m.start < cursor) return;
      html += U.esc(p.reqText.slice(cursor, m.start));
      var title = m.name + (m.lv ? ' · ' + m.lv : '');
      html += '<mark class="g' + (m.gi + 1) + '" title="' + U.esc(title) + '">' + U.esc(p.reqText.slice(m.start, m.end)) + '</mark>';
      cursor = m.end;
    });
    html += U.esc(p.reqText.slice(cursor));

    var hitNames = (p.hits || []).map(function (id) {
      var n = id;
      App.state.compiled.reqs.forEach(function (r) { if (r.id === id) n = r.name; });
      return { id: id, name: n };
    });
    var byGroup = {};
    hitNames.forEach(function (x) {
      var g = groups[groupOf(x.name)] || '工程基础';
      (byGroup[g] = byGroup[g] || []).push(x);
    });

    var mask = h('div', { class: 'drawer-mask', id: 'drawerMask' });
    var close = h('button', { class: 'icon-btn', 'aria-label': '关闭', html: '✕' });
    var jdNode = h('div', { class: 'jd-text', html: html || '<span style="color:#9c9284">（无要求文本）</span>' });

    var drawer = h('div', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '岗位详情' }, [
      p.synthetic ? h('div', { style: 'background:var(--orange-bg);border-bottom:1px solid #fbd5b0;padding:8px 20px;font-size:11.5px;color:#9a4a11' },
        ['示例数据，仅用于演示。示例链接不可访问。']) : null,
      h('div', { class: 'drawer-head' }, [
        h('div', { style: 'display:flex;align-items:flex-start;gap:12px' }, [
          h('div', { style: 'flex:1' }, [
            h('div', { style: 'font-size:17px;font-weight:700;line-height:1.45', text: p.name }),
            h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px' }, [
              P.dirChip(p.dir),
              h('span', { class: 'chip', text: '命中 ' + p.hitCount + ' / ' + App.state.compiled.reqs.length + ' 项' }),
              p.updatedAt ? h('span', { class: 'chip', text: '更新 ' + p.updatedAt }) : null,
              (p.flags && p.flags.dupId) ? h('span', { class: 'chip r', text: '重复 id' }) : null,
              (p.flags && p.flags.shortReq) ? h('span', { class: 'chip o', text: 'JD 偏短' }) : null
            ])
          ]),
          close
        ])
      ]),
      h('div', { class: 'drawer-body' }, [
        h('dl', { class: 'meta-grid', style: 'margin:0 0 16px' }, [
          h('div', {}, [h('dt', { text: '公司' }), h('dd', { text: co.name })]),
          h('div', {}, [h('dt', { text: '数据集' }), h('dd', { text: ds ? ds.name : '—' })]),
          h('div', {}, [h('dt', { text: '在招业务集团' }), h('dd', { text: (p.biz || []).join(' / ') || '—' })]),
          h('div', {}, [h('dt', { text: '工作地点' }), h('dd', { text: (p.loc || []).join(' / ') || '—' })]),
          h('div', {}, [h('dt', { text: '要求字数' }), h('dd', { class: 'num', text: (p.reqText || '').length + ' 字' })]),
          h('div', {}, [h('dt', { text: '原始 ID' }), h('dd', { class: 'mono', style: 'font-size:11.5px', text: p.rawId })])
        ]),
        h('div', { class: 'section-title', style: 'margin:6px 0 10px' }, [
          h('span', { text: '命中的能力' }),
          h('span', { class: 'lv-legend', text: '后面的字＝这个岗位要求到什么程度' })
        ]),
        h('div', {},
          groups.map(function (g) {
            var list = byGroup[g] || [];
            if (!list.length) return null;
            return h('div', { style: 'margin-bottom:10px' }, [
              h('div', { style: 'font-size:11px;color:var(--muted-2);margin-bottom:5px', text: g + '（' + list.length + '）' }),
              h('div', { style: 'display:flex;gap:5px;flex-wrap:wrap' }, list.map(function (x) {
                return h('span', {
                  class: 'chip line', style: 'cursor:pointer',
                  onclick: function () { location.hash = '#/analysis/capability/g/' + encodeURIComponent(g) + '/r/' + encodeURIComponent(x.id) + App.router.buildQuery({ from: P.here() }); }
                }, [h('i', { class: 'dot', style: 'background:' + (App.state.dict.groupColors[g] || '#9c9284') }), h('span', { text: x.name }), P.levelTag(lvMap[x.id])]);
              }))
            ]);
          })
        ),
        p.hitCount === 0 ? h('div', { style: 'font-size:12px;color:#9a4a11;background:var(--orange-bg);padding:9px 11px;border-radius:9px;margin-bottom:10px', text: '这个岗位没有命中任何能力项，可能 JD 过短或表述超出词典范围。它会被计入盲区池。' }) : null,
        h('div', { class: 'section-title', style: 'margin:18px 0 10px' }, [
          h('span', { text: '职位要求原文' }),
          h('span', { class: 'lv-legend', text: canEdit ? '选中一段话，就能把它加成一类能力' : '高亮处是系统认出的能力' })
        ]),
        jdNode
      ]),
      h('div', { class: 'drawer-foot' }, [
        p.synthetic || !p.link
          ? h('button', { class: 'btn btn-sm', disabled: 'disabled', text: '示例链接不可访问' })
          : h('a', { class: 'btn btn-sm btn-primary', href: p.link, target: '_blank', rel: 'noopener', text: '打开原始岗位 ↗' }),
        h('button', {
          class: 'btn btn-sm', text: '只看这个方向',
          onclick: function () { location.hash = '#/analysis/distribution/d/' + U.slug(p.dir); }
        }),
        canEdit ? h('button', {
          class: 'btn btn-sm', text: '+ 新增能力', style: 'margin-left:auto',
          onclick: function () { openSheet(currentSelection()); }
        }) : null
      ])
    ]);

    /* ---------- 选中一段话 → 就地新增能力 ---------- */
    var pickBar = h('div', { class: 'drawer-pick' });
    if (canEdit) drawer.appendChild(pickBar);

    function currentSelection() {
      var sel = window.getSelection && window.getSelection();
      if (!sel || sel.isCollapsed) return '';
      var nodeA = sel.anchorNode, nodeB = sel.focusNode;
      if (!nodeA || !jdNode.contains(nodeA)) return '';
      if (nodeB && !jdNode.contains(nodeB)) return '';
      var t = String(sel).replace(/\s+/g, ' ').trim();
      t = t.replace(/^[、，。；;：:\s]+|[、，。；;：:\s]+$/g, '');
      if (t.length < 2 || t.length > 30) return '';
      return t;
    }
    function syncPick() {
      var t = currentSelection();
      App.dom.clear(pickBar);
      if (!t) { pickBar.classList.remove('on'); return; }
      pickBar.classList.add('on');
      pickBar.appendChild(h('span', { class: 'pk-txt', text: '「' + t + '」' }));
      pickBar.appendChild(h('button', {
        class: 'btn btn-sm btn-primary', text: '+ 加为能力',
        onclick: function () { openSheet(t); }
      }));
    }
    drawer.addEventListener('mouseup', function () { setTimeout(syncPick, 0); });
    drawer.addEventListener('keyup', function (e) { if (e.shiftKey || e.key === 'Escape') setTimeout(syncPick, 0); });

    /* 表单做成抽屉里的浮层，不用全站那个 .modal —— 那层在抽屉下面，弹出来看不见 */
    function openSheet(prefill) {
      var cur = App.state.dict;
      var nameI = h('input', { class: 'input', value: prefill || '', placeholder: '如 打断机制' });
      var groupS = h('select', { class: 'select' }, groups.map(function (g) {
        return h('option', { value: g, text: g, selected: g === guessGroup(prefill || '') });
      }));
      var wordsI = h('input', { class: 'input', value: prefill || '', placeholder: '如 打断机制 / 打断 / interruption' });
      var msg = h('div', { class: 'form-msg' });
      var save = h('button', { class: 'btn btn-primary btn-sm', text: '保存并重新识别' });
      var sheet = h('div', { class: 'drawer-sheet' }, [
        h('div', { class: 'sh-head' }, [
          h('b', { text: '新增一类能力' }),
          h('button', { class: 'icon-btn', 'aria-label': '关闭', html: '✕', onclick: function () { sheet.remove(); } })
        ]),
        h('div', { class: 'sh-body' }, [
          h('p', { class: 'sh-tip', text: '保存后立刻生效：这个岗位、以及其他岗位里出现这些词的地方都会被标出来。' }),
          h('div', { class: 'field' }, [h('label', { text: '能力名称' }), nameI]),
          h('div', { class: 'field' }, [h('label', { text: '归到哪一类' }), groupS]),
          h('div', { class: 'field' }, [h('label', { text: '招聘要求里出现这些词就算（用 / 分隔同义词）' }), wordsI]),
          msg
        ]),
        h('div', { class: 'sh-foot' }, [
          h('button', { class: 'btn btn-sm', text: '取消', onclick: function () { sheet.remove(); } }),
          save
        ])
      ]);

      save.onclick = function () {
        var nm = nameI.value.trim(), words = wordsI.value.trim();
        if (!nm) { msg.className = 'form-msg err'; msg.textContent = '请填写能力名称'; return; }
        if (!words) { msg.className = 'form-msg err'; msg.textContent = '请填写至少一个匹配词'; return; }
        var pat = wordsToPattern(words);
        try { new RegExp(App.engine.jsPattern(pat), 'i'); }
        catch (e) { msg.className = 'form-msg err'; msg.textContent = '这些词没法当匹配词用：' + e.message; return; }
        var dup = null;
        cur.requirements.forEach(function (r) { if (r.name === nm) dup = r; });
        if (dup) {
          msg.className = 'form-msg err';
          msg.textContent = '已经有一类能力叫「' + nm + '」了，不用重复添加。';
          return;
        }
        cur.requirements.push({
          id: 'usr-' + U.hash(nm + pat), name: nm, group: groupS.value, pattern: pat,
          note: '在「' + p.name + '」的 JD 里手动新增', enabled: true, builtin: false
        });
        App.saveDict();                 // 内部会重编译 + 重新打标
        App.ui.toast('已新增「' + nm + '」', 'ok');
        reopen();                       // 重开抽屉，新高亮立刻可见
      };
      [nameI, wordsI].forEach(function (el) {
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter') save.onclick(); });
      });
      drawer.appendChild(sheet);
      setTimeout(function () { nameI.focus(); nameI.select(); }, 30);
    }

    function reopen() {
      document.removeEventListener('keydown', onKey);
      mask.remove();
      document.body.style.overflow = '';
      Vd.open(pid);
    }

    mask.appendChild(drawer);
    document.body.appendChild(mask);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { mask.classList.add('on'); });

    function doClose() {
      mask.classList.remove('on');
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      setTimeout(function () {
        mask.remove();
        if (lastFocus && lastFocus.focus) lastFocus.focus();
        var back = basePath();
        if (back && location.hash.indexOf('/p/') >= 0) location.hash = back + App.router.buildQuery();
      }, 180);
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        // 先关表单，再关抽屉：不然按 esc 会把整个抽屉收起，用户刚填的内容全没了
        var openSheetEl = drawer.querySelector('.drawer-sheet');
        if (openSheetEl) { e.preventDefault(); openSheetEl.remove(); return; }
        e.preventDefault(); doClose();
      }
      if (e.key === 'Tab') {
        var f = drawer.querySelectorAll('button, a[href], input, select, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    close.onclick = doClose;
    mask.onclick = function (e) { if (e.target === mask) doClose(); };
    document.addEventListener('keydown', onKey);
    setTimeout(function () { close.focus(); }, 80);
  };
})(window.App);

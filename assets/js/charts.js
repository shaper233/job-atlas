/* ============================================================
   charts.js —— 原生 SVG / CSS 图表（无外部依赖）
   ============================================================ */
window.App = window.App || {};
(function (App) {
  'use strict';
  var h = App.dom.h, U = App.utils;
  var C = App.charts = {};

  /* ---------- 横向条形 ---------- */
  C.bars = function (o) {
    var max = o.max || Math.max.apply(null, o.rows.map(function (r) { return r.val; }).concat([1]));
    var wrap = h('div', { class: 'bars', style: '--bl:' + (o.labelW || 150) + 'px;--bv:' + (o.valW || 118) + 'px' });
    o.rows.forEach(function (r, i) {
      var w = Math.max(1.5, r.val / max * 100);
      var row = h('div', {
        class: 'bar-row' + (o.onClick ? ' clickable' : ''),
        tabindex: o.onClick ? '0' : null,
        role: o.onClick ? 'button' : null,
        title: r.title || null
      }, [
        h('div', { class: 'bar-label' }, [document.createTextNode(r.label), r.sub ? h('small', { text: r.sub }) : null]),
        h('div', { class: 'bar-track' }, [h('div', { class: 'bar-fill', style: 'width:' + w + '%;background:' + (r.color || 'var(--blue)') })]),
        h('div', { class: 'bar-val' }, [h('b', { class: 'num', text: r.text != null ? r.text : U.num(r.val) }), r.right ? h('span', { text: r.right }) : null])
      ]);
      if (o.onClick) {
        row.addEventListener('click', function () { o.onClick(r); });
        row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onClick(r); } });
      }
      wrap.appendChild(row);
      if (o.stagger !== false && i < 10) {
        row.style.opacity = '0'; row.style.transform = 'translateY(4px)';
        setTimeout(function () { row.style.transition = 'opacity .3s, transform .3s'; row.style.opacity = '1'; row.style.transform = 'none'; }, Math.min(i, 12) * 18);
      }
    });
    return wrap;
  };

  /* ---------- 堆叠条（按公司） ---------- */
  C.stackBars = function (o) {
    var max = o.max || Math.max.apply(null, o.rows.map(function (r) { return r.total; }).concat([1]));
    var wrap = h('div', { class: 'bars' });
    o.rows.forEach(function (r) {
      var track = h('div', { class: 'stack-track' });
      (r.segs || []).forEach(function (s) {
        if (!s.val) return;
        var w = s.val / max * 100;
        var seg = h('div', {
          class: 'stack-seg' + (s.demo ? ' demo' : ''),
          style: 'width:' + w + '%;background:' + s.color,
          title: s.title || ''
        }, [w > 7 ? String(s.val) : '']);
        track.appendChild(seg);
      });
      var row = h('div', {
        class: 'stack-row' + (o.onClick ? ' clickable' : ''),
        tabindex: o.onClick ? '0' : null, role: o.onClick ? 'button' : null
      }, [
        h('div', { class: 'bar-label' }, [document.createTextNode(r.label), r.sub ? h('small', { text: r.sub }) : null]),
        track,
        h('div', { class: 'stack-meta' }, [h('b', { class: 'num', text: U.num(r.total) }),
          h('span', { text: U.pct(r.total, o.total) }), r.note ? h('span', { text: r.note }) : null])
      ]);
      if (o.onClick) {
        row.addEventListener('click', function () { o.onClick(r); });
        row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onClick(r); } });
      }
      wrap.appendChild(row);
    });
    return wrap;
  };

  /* ---------- 分化条（居中 0 轴） ---------- */
  C.diverging = function (o) {
    var max = o.max || Math.max.apply(null, o.rows.map(function (r) { return Math.abs(r.val); }).concat([1]));
    var wrap = h('div', {});
    var body = h('div', {});
    o.rows.forEach(function (r) {
      var pctW = Math.abs(r.val) / max * 50;
      var fill = h('div', { class: 'dv-fill ' + (r.val >= 0 ? 'pos' : 'neg'), style: (r.val >= 0 ? 'left:50%' : 'left:' + (50 - pctW) + '%') + ';width:' + Math.max(pctW, 0.6) + '%' });
      var row = h('div', { class: 'dv-row' }, [
        h('div', { class: 'bar-label', style: 'text-align:right' }, [document.createTextNode(r.label), r.sub ? h('small', { text: r.sub }) : null]),
        h('div', { class: 'dv-track' }, [fill]),
        h('div', { class: 'dv-val ' + (r.val >= 0 ? 'pos' : 'neg') }, [h('b', { class: 'num', text: (r.val > 0 ? '+' : '') + r.val.toFixed(1) + ' 个点' }),
          r.right ? h('div', { style: 'font-size:10.5px;color:var(--muted-2)', text: r.right }) : null])
      ]);
      if (o.onClick) { row.style.cursor = 'pointer'; row.onclick = function () { o.onClick(r); }; }
      body.appendChild(row);
    });
    wrap.appendChild(body);
    if (o.showScale !== false) {
      wrap.appendChild(h('div', { class: 'dv-scale' }, [
        h('span', { text: '← 低 ' + max.toFixed(0) + ' 个点' }),
        h('span', { text: '高 ' + max.toFixed(0) + ' 个点 →' })
      ]));
    }
    return wrap;
  };

  /* ---------- 雷达 ---------- */
  C.radar = function (o) {
    var ns = 'http://www.w3.org/2000/svg';
    var size = o.size || 330, cx = size / 2, cy = size / 2 + 4, R = size * 0.34;
    var n = o.axes.length, i;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '方向能力雷达图');

    function pt(i2, ratio) {
      var a = -Math.PI / 2 + i2 * 2 * Math.PI / n;
      return [cx + Math.cos(a) * R * ratio, cy + Math.sin(a) * R * ratio];
    }
    [1, .8, .6, .4, .2].forEach(function (r) {
      var d = '';
      for (i = 0; i < n; i++) { var p = pt(i, r); d += (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); }
      var poly = document.createElementNS(ns, 'path');
      poly.setAttribute('d', d + 'Z'); poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#e8ebf0'); poly.setAttribute('stroke-width', '1');
      svg.appendChild(poly);
    });
    for (i = 0; i < n; i++) {
      var p2 = pt(i, 1);
      var line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', cx); line.setAttribute('y1', cy);
      line.setAttribute('x2', p2[0]); line.setAttribute('y2', p2[1]);
      line.setAttribute('stroke', '#eef1f6');
      svg.appendChild(line);
      var lab = document.createElementNS(ns, 'text');
      var lp = pt(i, 1.18);
      lab.setAttribute('x', lp[0]); lab.setAttribute('y', lp[1]);
      lab.setAttribute('font-size', '10.5'); lab.setAttribute('fill', '#6b7280');
      lab.setAttribute('text-anchor', lp[0] > cx + 6 ? 'start' : (lp[0] < cx - 6 ? 'end' : 'middle'));
      lab.setAttribute('dominant-baseline', 'middle');
      lab.textContent = U.short(o.axes[i], 9);
      svg.appendChild(lab);
    }
    (o.series || []).forEach(function (s) {
      var d = '';
      s.values.forEach(function (v, k) {
        var p = pt(k, U.clamp(v, 0, 100) / 100);
        d += (k ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1);
      });
      var poly = document.createElementNS(ns, 'path');
      poly.setAttribute('d', d + 'Z');
      poly.setAttribute('fill', s.color); poly.setAttribute('fill-opacity', s.fill == null ? .14 : s.fill);
      poly.setAttribute('stroke', s.color); poly.setAttribute('stroke-width', s.dash ? 1.4 : 2);
      if (s.dash) poly.setAttribute('stroke-dasharray', '5 4');
      svg.appendChild(poly);
      s.values.forEach(function (v, k) {
        var p = pt(k, U.clamp(v, 0, 100) / 100);
        var dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]); dot.setAttribute('r', s.dash ? 2 : 2.8);
        dot.setAttribute('fill', '#fff'); dot.setAttribute('stroke', s.color); dot.setAttribute('stroke-width', '1.6');
        svg.appendChild(dot);
      });
    });
    return svg;
  };

  /* ---------- 迷你条形 ---------- */
  C.spark = function (values, hotIdx) {
    var max = Math.max.apply(null, values.concat([1]));
    var wrap = h('div', { class: 'spark' });
    values.forEach(function (v, i) {
      wrap.appendChild(h('i', {
        class: (i === hotIdx ? 'hot' : ''),
        style: 'height:' + Math.max(8, v / max * 100) + '%'
      }));
    });
    return wrap;
  };

  /* ---------- 热度格 ---------- */
  C.heat = function (rows, cols, get) {
    var grid = h('div', { class: 'heat', style: 'grid-template-columns:120px repeat(' + cols.length + ',1fr)' });
    grid.appendChild(h('div'));
    cols.forEach(function (c) { grid.appendChild(h('div', { style: 'font-size:10px;color:var(--muted);text-align:center;padding:4px 2px', text: U.short(c, 6) })); });
    rows.forEach(function (r) {
      grid.appendChild(h('div', { style: 'font-size:10.5px;color:var(--muted);padding:6px 4px;text-align:right', text: U.short(r, 8) }));
      cols.forEach(function (c) {
        var v = get(r, c);
        var a = Math.min(1, v / 90);
        grid.appendChild(h('div', {
          class: 'heat-cell',
          style: 'background:rgba(47,92,255,' + (a * .82 + .03) + ');color:' + (a > .5 ? '#fff' : '#334155'),
          title: r + ' × ' + c + '：' + v.toFixed(1) + '%',
          text: v ? v.toFixed(0) : '·'
        }));
      });
    });
    return grid;
  };
})(window.App);

/* 登录 / 注册 */
App.views.login = function (root, route) {
  var h = App.dom.h, U = App.utils;
  App.dom.clear(root);

  var mode = 'login';
  var msg = h('div', { class: 'form-msg' });
  var userInput = h('input', { class: 'input', placeholder: '账号，例如 admin', autocomplete: 'username' });
  var pwdInput = h('input', { class: 'input', type: 'password', placeholder: '密码', autocomplete: 'current-password' });
  var pwd2 = h('input', { class: 'input', type: 'password', placeholder: '确认密码' });
  var pwd2Field = h('div', { class: 'field hidden' }, [h('label', { text: '确认密码' }), pwd2]);
  var submit = h('button', { class: 'btn btn-primary btn-block', style: 'margin-top:6px;padding:11px', text: '登录' });
  var switchBtn = h('button', { class: 'link-btn', style: 'font-size:12.5px', text: '没有账号？注册一个' });
  var roleSel = h('select', { class: 'select' }, [
    h('option', { value: 'user', text: '普通用户 · 只读分析' }),
    h('option', { value: 'admin', text: '管理员 · 可管理数据与词典' })
  ]);
  var roleField = h('div', { class: 'field hidden' }, [h('label', { text: '账号角色（原型体验用）' }), roleSel]);

  function setMode(m) {
    mode = m;
    msg.textContent = ''; msg.className = 'form-msg';
    submit.textContent = m === 'login' ? '登录' : '注册并进入';
    switchBtn.textContent = m === 'login' ? '没有账号？注册一个' : '已有账号？去登录';
    pwd2Field.classList.toggle('hidden', m === 'login');
    roleField.classList.toggle('hidden', m === 'login');
    pwdInput.setAttribute('autocomplete', m === 'login' ? 'current-password' : 'new-password');
  }
  switchBtn.onclick = function () { setMode(mode === 'login' ? 'register' : 'login'); };

  function fail(t) { msg.textContent = t; msg.className = 'form-msg err'; }
  function done(user) {
    App.state.user = user;
    var next = (route.query && route.query.next) || '#/dashboard';
    location.hash = next.indexOf('#/') === 0 ? next : '#/dashboard';
  }

  submit.onclick = function () {
    var name = userInput.value.trim(), pwd = pwdInput.value;
    if (!name || !pwd) return fail('请填写账号与密码');
    var res = mode === 'login' ? App.auth.login(name, pwd) : (pwd !== pwd2.value ? { err: '两次密码不一致' } : App.auth.register(name, pwd, roleSel.value));
    if (res.err) return fail(res.err);
    msg.textContent = '正在进入…'; msg.className = 'form-msg ok';
    setTimeout(function () { done(res.user); }, 180);
  };
  pwdInput.onkeydown = function (e) { if (e.key === 'Enter') submit.click(); };

  function demo(user, pwd) {
    var res = App.auth.login(user, pwd);
    if (res.err) return fail(res.err);
    done(res.user);
  }

  function preview() {
    var agg = App.compute();
    var top = agg.dirs.slice(0, 4);
    if (!top.length) return null;
    var max = top[0].n || 1;
    return h('div', { class: 'login-preview' }, [h('div', { class: 'ph', text: '实时预览 · 当前数据集的方向分布' })].concat(top.map(function (d) {
      return h('div', { class: 'pr' }, [
        h('span', { text: d.dir }),
        h('div', { class: 'pt' }, [h('div', { class: 'pf', style: 'width:' + Math.max(4, d.n / max * 100) + '%' })]),
        h('span', { class: 'pc', text: String(d.n) })
      ]);
    })).concat([h('div', { style: 'font-size:10.5px;color:rgba(255,255,255,.45);margin-top:10px', text: '数据：阿里 2027 届 160 条 + 示例公司 60 条' })]));
  }

  var brand = h('div', { class: 'login-brand' }, [
    h('div', { class: 'logo-row' }, [
      h('div', { class: 'brand-mark', style: 'width:32px;height:32px', html: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 18V7m5 11V4m5 14v-8m5 8V9"/></svg>' }),
      h('div', { style: 'font-weight:800;font-size:14px;letter-spacing:.02em' }, ['岗位图谱', h('span', { style: 'display:block;font-size:9.5px;letter-spacing:.16em;opacity:.6;font-weight:500', text: 'JOB DEMAND ATLAS' })])
    ]),
    h('h1', { html: '把校招 JD 拆成<br><em>能力需求图谱</em>，<br>而不是一堆表格。' }),
    h('p', { class: 'lead', text: '上传你爬到的岗位数据，系统按方向归类、逐项统计职位要求出现的频率，并支持从方向一路下钻到具体岗位原文。每条标签都能点回原句。' }),
    preview(),
    h('div', { class: 'login-stats' }, [
      h('div', {}, [h('b', { text: String(App.data.allPositions().length) }), h('span', { text: '岗位样本' })]),
      h('div', {}, [h('b', { text: String(App.state.dict.directions.length) }), h('span', { text: '方向分类' })]),
      h('div', {}, [h('b', { text: String(App.state.dict.requirements.length) }), h('span', { text: '类能力' })])
    ])
  ]);

  var card = h('div', { class: 'login-card' }, [
    h('h2', { text: '登录工作台' }),
    h('div', { class: 'sub', text: '账号与数据保存在本机浏览器，原型阶段不上传服务器' }),
    h('div', { class: 'field' }, [h('label', { text: '账号' }), userInput]),
    h('div', { class: 'field' }, [h('label', { text: '密码' }), pwdInput]),
    pwd2Field, roleField,
    submit, msg,
    h('div', { style: 'display:flex;justify-content:between;align-items:center;margin-top:12px;gap:10px' }, [
      switchBtn,
      h('span', { style: 'margin-left:auto;font-size:11.5px;color:var(--muted-2)', text: '体验账号：' })
    ]),
    h('div', { class: 'demo-row' }, [
      h('button', { class: 'demo-btn', onclick: function () { demo('admin', 'admin123'); } }, [
        h('b', { text: '管理员 · admin' }), h('span', { text: '密码 admin123 · 可上传与改词典' })
      ]),
      h('button', { class: 'demo-btn', onclick: function () { demo('user', 'user123'); } }, [
        h('b', { text: '普通用户 · user' }), h('span', { text: '密码 user123 · 只读分析' })
      ])
    ]),
    h('div', { style: 'margin-top:18px;font-size:11px;color:var(--muted-2);line-height:1.7', text: '数据来源：阿里巴巴 2027 届校招真实岗位 160 条（已清洗）+ 虚构公司「星驰科技」示例 60 条（仅用于对比演示）' })
  ]);

  root.appendChild(h('div', { class: 'login-wrap' }, [brand, h('div', { class: 'login-form-side' }, [card])]));
  setTimeout(function () { userInput.focus(); }, 60);
};

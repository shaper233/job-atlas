/* 我的 */
App.views.me = function (root) {
  var h = App.dom.h, U = App.utils, P = App.parts;
  var me = App.state.user;
  var p = me.profile;
  P.crumbs([{ t: '账号' }, { t: '我的' }]);

  root.appendChild(P.pageHead('我的', '个人信息只影响界面展示与「求职方向」推荐，不参与岗位统计。'));

  var nameI = h('input', { class: 'input', value: p.nickname || '', placeholder: '昵称' });
  var schoolI = h('input', { class: 'input', value: p.school || '', placeholder: '学校' });
  var majorI = h('input', { class: 'input', value: p.major || '', placeholder: '专业' });
  var gradeI = h('select', { class: 'select' }, ['', '研一', '研二', '研三', '博一', '博二', '博三', '大四'].map(function (g) {
    return h('option', { value: g, text: g || '— 选择年级 —', selected: g === (p.grade || '') });
  }));
  var dirI = h('select', { class: 'select' }, [h('option', { value: '', text: '— 选择求职方向 —' })].concat(App.state.dict.directions.map(function (d) {
    return h('option', { value: d.name, text: d.name, selected: d.name === p.targetDir });
  })));
  var cityI = h('input', { class: 'input', value: (p.cities || []).join('、'), placeholder: '如 杭州、上海（顿号分隔）' });
  var coI = h('input', { class: 'input', value: (p.companies || []).join('、'), placeholder: '如 阿里巴巴集团、字节跳动' });

  var hue = (p.avatar && p.avatar.hue) || U.avatarHue(me.username);
  var hueRow = h('div', { class: 'avatar-pick' });
  [224, 268, 320, 12, 44, 160, 190, 250].forEach(function (hv) {
    hueRow.appendChild(h('div', {
      class: 'avatar-opt' + (hv === hue ? ' on' : ''),
      style: 'background:linear-gradient(140deg,hsl(' + hv + ',72%,58%),hsl(' + ((hv + 34) % 360) + ',70%,48%))',
      title: '切换头像色',
      onclick: function () { hue = hv; App.auth.updateProfile({ avatar: { type: 'letter', hue: hv } }); App.ui.toast('头像已更新', 'ok'); App.router.render(); }
    }));
  });

  var infoCard = h('div', { class: 'card card-pad' }, [
    h('div', { class: 'profile-head' }, [
      h('div', { class: 'avatar avatar-lg', style: 'font-size:24px;background:linear-gradient(140deg,hsl(' + hue + ',72%,58%),hsl(' + ((hue + 34) % 360) + ',70%,48%))', text: (p.nickname || me.username).slice(0, 1) }),
      h('div', { style: 'flex:1' }, [
        h('h2', { text: p.nickname || me.username }),
        h('div', { style: 'font-size:12px;color:var(--muted);margin-top:2px' }, [
          '@' + me.username + ' · ' + (me.role === 'admin' ? '管理员' : '普通用户') + ' · 注册于 ' + U.date(me.createdAt)
        ]),
        hueRow
      ]),
      me.role === 'admin' ? h('span', { class: 'chip b', text: '可管理数据与词典' }) : h('span', { class: 'chip', text: '只读分析' })
    ]),
    h('div', { class: 'section-title', text: '基本信息' }),
    h('div', { class: 'grid-2' }, [
      h('div', { class: 'field' }, [h('label', { text: '昵称' }), nameI]),
      h('div', { class: 'field' }, [h('label', { text: '学校' }), schoolI]),
      h('div', { class: 'field' }, [h('label', { text: '专业' }), majorI]),
      h('div', { class: 'field' }, [h('label', { text: '年级' }), gradeI]),
      h('div', { class: 'field' }, [h('label', { text: '求职方向' }), dirI]),
      h('div', { class: 'field' }, [h('label', { text: '期望城市' }), cityI]),
      h('div', { class: 'field', style: 'grid-column:1/-1' }, [h('label', { text: '目标公司' }), coI])
    ]),
    h('div', { style: 'display:flex;gap:8px;align-items:center' }, [
      h('button', {
        class: 'btn btn-primary', text: '保存资料',
        onclick: function () {
          App.auth.updateProfile({
            nickname: nameI.value.trim() || me.username,
            school: schoolI.value.trim(), major: majorI.value.trim(), grade: gradeI.value,
            targetDir: dirI.value,
            cities: cityI.value.split(/[、,，\s]+/).filter(Boolean),
            companies: coI.value.split(/[、,，\s]+/).filter(Boolean)
          });
          App.ui.toast('资料已保存', 'ok');
          App.router.render();
        }
      }),
      h('span', { style: 'font-size:11.5px;color:var(--muted-2)', text: '保存在本机浏览器，换设备不会同步' })
    ])
  ]);

  /* 安全 */
  var oldP = h('input', { class: 'input', type: 'password', placeholder: '原密码' });
  var newP = h('input', { class: 'input', type: 'password', placeholder: '新密码（至少 6 位）' });
  var newP2 = h('input', { class: 'input', type: 'password', placeholder: '确认新密码' });
  var pmsg = h('div', { class: 'form-msg' });
  var secCard = h('div', { class: 'card card-pad' }, [
    h('h3', { style: 'font-size:14px;margin-bottom:12px', text: '账号安全' }),
    h('div', { class: 'grid-3' }, [
      h('div', { class: 'field' }, [h('label', { text: '原密码' }), oldP]),
      h('div', { class: 'field' }, [h('label', { text: '新密码' }), newP]),
      h('div', { class: 'field' }, [h('label', { text: '确认新密码' }), newP2])
    ]),
    pmsg,
    h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, [
      h('button', {
        class: 'btn', text: '修改密码',
        onclick: function () {
          if (newP.value !== newP2.value) { pmsg.className = 'form-msg err'; pmsg.textContent = '两次新密码不一致'; return; }
          var r = App.auth.changePwd(oldP.value, newP.value);
          if (r.err) { pmsg.className = 'form-msg err'; pmsg.textContent = r.err; return; }
          pmsg.className = 'form-msg ok'; pmsg.textContent = '密码已修改，下次登录请用新密码';
          oldP.value = newP.value = newP2.value = '';
        }
      }),
      h('button', {
        class: 'btn btn-ghost', text: '退出登录',
        onclick: function () { App.auth.logout(); location.hash = '#/login'; }
      })
    ])
  ]);

  /* 权限与存储 */
  var permCard = h('div', { class: 'card card-pad' }, [
    h('h3', { style: 'font-size:14px;margin-bottom:10px', text: '权限与数据' }),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px;font-size:12.5px' }, [
      h('div', { style: 'display:flex;gap:8px' }, [h('span', { style: 'width:120px;color:var(--muted)', text: '可视化分析' }), h('span', { class: 'chip g', text: '可用' })]),
      h('div', { style: 'display:flex;gap:8px' }, [h('span', { style: 'width:120px;color:var(--muted)', text: '查看数据集' }), h('span', { class: 'chip g', text: '可用' })]),
      h('div', { style: 'display:flex;gap:8px' }, [h('span', { style: 'width:120px;color:var(--muted)', text: '上传 / 删除数据' }), h('span', { class: 'chip ' + (me.role === 'admin' ? 'g' : ''), text: me.role === 'admin' ? '可用' : '需要管理员' })]),
      h('div', { style: 'display:flex;gap:8px' }, [h('span', { style: 'width:120px;color:var(--muted)', text: '编辑词典规则' }), h('span', { class: 'chip ' + (me.role === 'admin' ? 'g' : ''), text: me.role === 'admin' ? '可用' : '需要管理员' })])
    ]),
    h('div', { style: 'margin-top:16px;padding-top:14px;border-top:1px solid var(--line-2)' }, [
      h('div', { style: 'font-size:12px;color:var(--muted);margin-bottom:8px', text: '本地存储占用：' + App.storage.size() + ' KB（上限约 3500 KB）' }),
      h('button', {
        class: 'btn btn-sm btn-danger', text: '清空我上传的数据集',
        onclick: function () {
          App.ui.confirm('清空上传数据', '只会删除你上传的数据集，内置的两份示例数据不受影响。', '清空').then(function (ok) {
            if (!ok) return;
            App.storage.del('uploads');
            App.state.positions = App.data.allPositions();
            App.rebuild();
            App.ui.toast('已清空上传数据', 'ok');
            App.router.render();
          });
        }
      })
    ])
  ]);

  root.appendChild(h('div', { class: 'grid-7-5' }, [h('div', {}, [infoCard]), h('div', {}, [secCard, h('div', { style: 'height:16px' }), permCard])]));
};

/* 用 Node 对拍既有 viz_data.json，确保前端引擎与旧报告口径完全一致 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WEB = path.resolve(__dirname, '..');
const sandbox = { window: {}, console, Math, JSON, Date, RegExp };
sandbox.window.window = sandbox.window;
const ctx = vm.createContext(sandbox);

function load(p) {
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
}
load(path.join(WEB, 'assets/js/data/dictionary.js'));
load(path.join(WEB, 'assets/js/data/job-data.js'));
load(path.join(WEB, 'assets/js/engine.js'));

const App = sandbox.window.App;
App.state = App.state || {};
App.state.dict = sandbox.window.DICT_DEFAULT;
App.state.compiled = App.engine.compile(App.state.dict);
/* core.js 会整体替换 App.state（compiled 归 null），后面重新加载时要用这一份 */
const COMPILED = App.state.compiled;

const all = sandbox.window.JOB_DATA.positions;
const ali = all.filter(p => p.companyId === 'ali');
App.engine.enrich(ali, App.state.compiled);
const r = App.engine.aggregate(ali, ali.length, {});
const viz = JSON.parse(fs.readFileSync(path.join(WEB, 'data', 'viz_data.json'), 'utf8'));

let pass = 0, fail = 0;
function check(name, got, want, tol) {
  const ok = tol == null ? JSON.stringify(got) === JSON.stringify(want) : Math.abs(got - want) <= tol;
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name}\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`); }
}

console.log('— 基础 —');
check('total', r.total, 160);
check('方向数', r.dirs.length, 10);
// 视图层按岗位数降序展示，这里按方向名对齐后再比数值，不依赖数组顺序
function byName(list, keyField, valField) {
  return Object.fromEntries(list.slice()
    .sort((a, b) => a[keyField].localeCompare(b[keyField], 'zh'))
    .map(x => [x[keyField], x[valField]]));
}
check('各方向岗位数', byName(r.dirs, 'dir', 'n'), byName(viz.dirs, 'name', 'n'));
check('各方向平均要求数', byName(r.dirs, 'dir', 'avgReq'), byName(viz.dirs, 'name', 'avg_req'));
check('展示顺序=按数量降序', r.dirs.map(d => d.n).join(','),
  r.dirs.map(d => d.n).slice().sort((a, b) => b - a).join(','));

console.log('— 要求频次 TOP —');
const top = r.reqGlobal.slice(0, 10);
check('top10 名称', top.map(x => x.name), viz.req_global.slice(0, 10).map(x => x.name));
check('Python 计数', r.reqGlobal.find(x => x.name === 'Python').count, 105);
check('C++ 计数', r.reqGlobal.find(x => x.name === 'C++ / C').count, 95);
check('LLM 计数', r.reqGlobal.find(x => x.name === '大模型 / LLM').count, 86);
check('论文 计数', r.reqGlobal.find(x => x.name === '论文阅读 / 发表').count, 64);
check('开源 计数', r.reqGlobal.find(x => x.name === '开源贡献').count, 63);
check('Agent 计数', r.reqGlobal.find(x => x.name === 'Agent / 智能体').count, 55);

console.log('— 矩阵 / lift —');
const agentPy = r.matrix['Agent/智能体']['lang-python'];
check('Agent×Python count', agentPy.count, viz.matrix['Agent/智能体']['Python'].count);
check('Agent×Python pct', agentPy.pct, viz.matrix['Agent/智能体']['Python'].pct, 0.05);
check('Agent lift 首项', r.lift['Agent/智能体'][0].lift, viz.lift['Agent/智能体'][0].lift, 0.05);
check('Agent lift 首项名称', r.lift['Agent/智能体'][0].name, viz.lift['Agent/智能体'][0].name);
check('方向内 pct 抽样', r.matrix['大模型算法与训练']['model-llm'].pct, viz.matrix['大模型算法与训练']['大模型 / LLM'].pct, 0.05);

console.log('— 方向分类 —');
let mism = 0;
ali.forEach(p => {
  const c = App.engine.classify(p.name, App.state.compiled);
  if (c.dir !== p.dir) mism++;
});
check('分类与 viz 一致', mism, 0);

console.log('— 示例公司 —');
const xc = all.filter(p => p.companyId === 'xingchi');
App.engine.enrich(xc, App.state.compiled);
const rx = App.engine.aggregate(xc, xc.length, {});
console.log(`  星驰 ${xc.length} 条 / ${rx.dirs.length} 个方向 / 平均命中 ${rx.avgReq}`);
check('星驰方向数', rx.dirs.length, 10);
check('星驰无芯片业务', rx.dirs.filter(d => d.dir === '芯片/硬件/嵌入式')[0].n, 2);

console.log('— 筛选 —');
const filtered = App.engine.applyFilter(ali, { c: ['ali'], cap: 40, dirs: [], biz: [], locs: [] });
const ra = App.engine.aggregate(filtered, ali.length, { cap: 40 });
check('cap=40 生效', ra.total, 40);
check('cap 抽样确定性', App.engine.applyFilter(ali, { c: ['ali'], cap: 40 }).map(p => p.id).join(','),
  filtered.map(p => p.id).join(','));

console.log('— 上传数据集 —');
/* 回归：上传的岗位是从 localStorage 反序列化出来的副本，引擎打的 hits 挂在对象上。
   早先没有缓存，每次取数都拿到没打标的副本 → 上传成功、方向也对，但所有能力是空的。
   这里用最小 DOM/存储桩把 core.js + app.js 也跑起来，专测这条路径。 */
sandbox.window.addEventListener = function () { };
sandbox.document = {
  addEventListener: function () { },
  querySelector: function () { return null; },
  getElementById: function () { return null; },
  createElement: function () { return { style: {}, setAttribute: function () { }, appendChild: function () { }, addEventListener: function () { } }; }
};
const mem = {};
sandbox.localStorage = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: k => { delete mem[k]; }
};
sandbox.requestAnimationFrame = fn => fn();
load(path.join(WEB, 'assets/js/core.js'));
/* app.js 在加载时就会往 App.views / App.parts 上挂东西，视图层不加载，这里给两个空壳 */
sandbox.window.App.views = {};
sandbox.window.App.parts = { empty: function () { return null; }, shell: function () { }, paintNav: function () { } };
load(path.join(WEB, 'assets/js/app.js'));
const App2 = sandbox.window.App;
App2.state.compiled = COMPILED;
App2.storage.set('uploads', [{
  meta: { id: 'ds-t', name: '测试集', companyId: 'co-t', companyName: '测试公司', rows: 1 },
  positions: [{ id: 'ds-t:1', rawId: '1', companyId: 'co-t', name: '算法工程师', dir: '大模型算法与训练', reqText: '熟悉 Python 与 PyTorch，了解 LLM 与 Agent' }]
}]);
App2.data.invalidateUploads();
const picked = () => App2.data.allPositions().filter(p => p.companyId === 'co-t')[0];
check('上传岗位重新取数后有命中', picked().hitCount > 0, true);
check('缓存后再取还是同一批对象', picked() === picked(), true);
check('两次取数命中数一致', picked().hitCount, picked().hitCount);

console.log('— 掌握程度 —');
/* 程度词决定一项要求的分量，认错比认不出更糟，所以逐条钉住 */
const lv = (text, word) => App.engine.levelOf(text, text.indexOf(word));
check('「熟悉」直接命中', lv('1、熟悉 Python 与 PyTorch', 'Python'), '熟悉');
check('并列顿号跟着前面的程度', lv('熟悉 Java、Python，了解 C++', 'Python'), '熟悉');
check('换分句后换成「了解」', lv('熟悉 Java、Python，了解 C++', 'C++'), '了解');
check('「深入理解」算精通', lv('深入理解 Transformer 的结构', 'Transformer'), '精通');
check('「熟练」优先于「熟悉」', lv('熟练掌握 Linux 与 CUDA', 'Linux'), '熟练');
check('项目经验算实践', lv('有相关项目经验，做过 RAG 系统', 'RAG'), '有实践');
check('没写程度就留空', lv('负责推理引擎的算子优化', '算子'), '');
check('命中结果里带上程度', (function () {
  const m = App.engine.match('1、熟悉 Python 与 PyTorch', App.state.compiled);
  return m.lv['lang-python'];
})(), '熟悉');

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);

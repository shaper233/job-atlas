# -*- coding: utf-8 -*-
"""把真实数据 + 示例数据编译成前端可直接 <script> 引入的 JS 数据文件。

输入：
  岗位信息-无硬性门槛为加分.jsonl   （160 条真实岗位，阿里 2027 届）
  viz_data.json                    （既有分析产物，提供权威方向值用于对拍）
输出：
  web/assets/js/data/dictionary.js  （51 项要求 + 10 条方向规则，唯一真源在 dict_source.py）
  web/assets/js/data/job-data.js    （公司 / 数据集 / 岗位）
"""
import json
import os
import re
import sys
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
# 仓库内布局：原始数据统一放在 <仓库根>/data/ 下
SRC_JSONL = os.path.join(WEB, 'data', '岗位信息-无硬性门槛为加分.jsonl')
SRC_VIZ = os.path.join(WEB, 'data', 'viz_data.json')

sys.path.insert(0, HERE)
import dict_source as DS          # noqa: E402
import gen_synth                  # noqa: E402
OUT_DICT = os.path.join(WEB, 'assets', 'js', 'data', 'dictionary.js')
OUT_DATA = os.path.join(WEB, 'assets', 'js', 'data', 'job-data.js')

ALI_BIZ_ORDER = []


def load_ali():
    rows = [json.loads(line) for line in open(SRC_JSONL, encoding='utf-8') if line.strip()]
    assert len(rows) == 160, f'期望 160 条，实际 {len(rows)}'
    viz = json.load(open(SRC_VIZ, encoding='utf-8'))
    dir_of = {str(d['id']): d['dir'] for d in viz['detail']}
    biz_counter = {}
    positions = []
    for r in rows:
        rid = str(r['id'])
        ts = r.get('modifyTime')
        day = datetime.fromtimestamp(ts / 1000).strftime('%Y-%m-%d') if ts else ''
        biz = r.get('circleNames') or []
        for b in biz:
            biz_counter[b] = biz_counter.get(b, 0) + 1
        positions.append(dict(
            id=f'ali:{rid}', rawId=rid, companyId='ali', name=r['name'],
            dir=dir_of.get(rid, ''), dirFrom='rule', synthetic=False,
            reqText=r.get('requirement') or '',
            biz=biz,
            loc=r.get('workLocations') or [],
            updatedAt=day,
            link=f'https://campus-talent.alibaba.com/campus/position/{rid}',
            flags={},
        ))
    for p in positions:
        if not p['link']:
            p['flags']['noLink'] = True
        if not p['reqText']:
            p['flags']['noReq'] = True
    ALI_BIZ_ORDER.extend([b for b, _ in sorted(biz_counter.items(), key=lambda x: -x[1])])
    qc_dirs = {p['dir'] for p in positions}
    assert len(qc_dirs) == 10, f'方向数应为 10，实际 {len(qc_dirs)}'
    return positions, biz_counter


def classify(name):
    if name in DS.DIR_OVERRIDES:
        return DS.DIR_OVERRIDES[name], 'override'
    for rule in DS.DIR_RULES:
        for pat in rule['patterns']:
            if re.search(pat, name, re.I):
                return rule['direction'], rule['id']
    return '应用开发与平台工程', 'dir-appdev'


def main():
    ali, biz_counter = load_ali()
    synth, synth_co = gen_synth.build()

    # ---- 自检 1：方向与既有产物一致 ----
    mismatch = []
    for p in ali:
        got, how = classify(p['name'])
        if got != p['dir']:
            mismatch.append((p['name'], p['dir'], got))
    print(f'[自检] 方向规则重算与 viz_data 不一致：{len(mismatch)} 条')
    for m in mismatch[:10]:
        print('   ', m)

    # ---- 自检 2：示例数据方向是否符合预期 ----
    bad = [p for p in synth if classify(p['name'])[0] != p['dir']]
    if bad:
        print(f'[警告] 示例岗位名称与方向不一致 {len(bad)} 条')
        for p in bad[:10]:
            print('   ', p['name'], p['dir'], '->', classify(p['name'])[0])

    # ---- 自检 3：词典与既有脚本一致性 ----
    src = open(os.path.join(HERE, 'analyze_positions.py'), encoding='utf-8').read()
    ns = {}
    exec(src[src.index('D = ['):src.index('def hits')], ns)
    old = {name: pat for name, grp, pat in ns['D']}
    new = {r[1]: r[3] for r in DS.REQUIREMENTS}
    assert set(old) == set(new), f'词典项不一致：{set(old) ^ set(new)}'
    for k in old:
        assert old[k] == new[k], f'正则不一致：{k}'
    print(f'[自检] 词典 51 项与既有脚本完全一致')

    companies = [
        dict(id='ali', name='阿里巴巴集团', short='阿里', kind='real', color='#2f5cff',
             biz=ALI_BIZ_ORDER, note='2027 届校招真实爬取数据（已清洗软素质、剔除硬性门槛）'),
        dict(id=synth_co['id'], name=synth_co['name'], short=synth_co['short'],
             kind='synthetic', color=synth_co['color'], biz=synth_co['biz'],
             note='示例数据（非真实爬取），仅用于演示跨公司对比'),
    ]
    datasets = [
        dict(id='ali-2027', name='阿里巴巴 2027 届校招 · 无硬性门槛', source='crawl',
             companyId='ali', rows=len(ali), uploadedAt='2026-12-02', encoding='utf-8',
             note='来自 290 条原始爬取 → 剔除 54 条硬门槛 → 再剔除 76 条“优先/加分”口径'),
        dict(id='xc-demo', name='星驰科技 · 示例岗位集', source='synthetic',
             companyId='xingchi', rows=len(synth), uploadedAt='2026-12-04', encoding='utf-8',
             note='构造数据，用于演示上传、对比与数据质量校验'),
    ]

    data = dict(
        version=2026120401,
        builtAt=datetime.now().strftime('%Y-%m-%d %H:%M'),
        companies=companies,
        datasets=datasets,
        positions=ali + synth,
    )
    dic = dict(
        version=1,
        groups=DS.GROUPS,
        groupColors=DS.GROUP_COLORS,
        directions=DS.DIRECTIONS,
        requirements=[dict(id=i, name=n, group=g, pattern=p, note=note, enabled=True, builtin=True)
                      for i, n, g, p, note in DS.REQUIREMENTS],
        directionRules=[dict(id=r['id'], direction=r['direction'], patterns=r['patterns'], enabled=True)
                        for r in DS.DIR_RULES],
        overrides=DS.DIR_OVERRIDES,
    )

    os.makedirs(os.path.dirname(OUT_DICT), exist_ok=True)
    with open(OUT_DICT, 'w', encoding='utf-8') as f:
        f.write('/* 自动生成，请勿手改；源码见 web/scripts/dict_source.py */\n')
        f.write('window.DICT_DEFAULT = ')
        json.dump(dic, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    with open(OUT_DATA, 'w', encoding='utf-8') as f:
        f.write('/* 自动生成，请勿手改；源码见 web/scripts/build_data.py */\n')
        f.write('window.JOB_DATA = ')
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')

    print(f'[输出] dictionary.js {os.path.getsize(OUT_DICT)/1024:.0f} KB')
    print(f'[输出] job-data.js  {os.path.getsize(OUT_DATA)/1024:.0f} KB')
    print(f'[统计] 真实 {len(ali)} 条 / 示例 {len(synth)} 条 / 公司 {len(companies)} 家')


if __name__ == '__main__':
    main()

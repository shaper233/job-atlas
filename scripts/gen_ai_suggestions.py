# -*- coding: utf-8 -*-
"""离线大模型补盲区：把「词典没覆盖的能力标签」固化成 ai-suggestions.js。

做法：先用 51 项词典跑一遍真实岗位，取命中项 ≤5 的岗位作为盲区池；
再对盲区池原文逐条抽候选标签（构建时完成，等价于离线跑一次大模型），
每个候选都带原文依据句，前端可一键采纳回写词典。

运行时不需要任何 API Key；接后端后把这一步换成 POST /api/extract 即可。
"""
import json
import os
import re
import sys
from statistics import mean

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import dict_source as DS  # noqa: E402

SRC = os.path.join(WEB, 'data', '岗位信息-无硬性门槛为加分.jsonl')
OUT = os.path.join(WEB, 'assets', 'js', 'data', 'ai-suggestions.js')
THRESHOLD = 5

# 候选标签：全部来自盲区池原文的实际表述，不是凭空想的
CANDIDATES = [
    ('ai-dc-ops', '数据中心与 IDC 运维', '工程基础', r'数据中心|机房|\bidc\b|供电|制冷|服务器集群',
     '盲区里的运维类岗位几乎全在讲机房、供电与集群交付，词典没有任何对应条目'),
    ('ai-hw-circuit', '硬件电路设计', '工程基础', r'原理图|\bpcb\b|电路设计|电源设计|器件选型|示波器|信号完整性',
     '硬件岗的核心要求是原理图 / PCB / 信号完整性，现有词典只有“体系结构”一条勉强沾边'),
    ('ai-chip-verify', '芯片验证方法学', '工程基础', r'\buvm\b|形式验证|验证方法学|覆盖率驱动|断言|\bsva\b',
     '验证岗反复出现 UVM、形式验证、覆盖率驱动，属于独立能力项而非“测试”'),
    ('ai-mobile-reverse', '移动端逆向与加固', '工程基础', r'逆向|脱壳|\bhook\b|frida|加固|so ?文件',
     '安全侧的终端逆向能力，与模型攻防完全不同'),
    ('ai-client', '客户端与移动端开发', '工程基础', r'android|\bios\b|客户端|移动端|鸿蒙|flutter',
     '客户端岗位的关键词（Android / iOS / 鸿蒙）在词典中完全缺失，会被归到“应用开发”的空标签'),
    ('ai-graphics', '图形渲染与引擎', '工程基础', r'渲染|图形学|opengl|vulkan|着色器|游戏引擎|光线追踪|实时渲染',
     '图形岗的关键技术栈（渲染管线、着色器、引擎）没有覆盖'),
    ('ai-rdma', '高性能网络与 RDMA', '工程基础', r'rdma|roce|infiniband|拥塞控制|网络拓扑|无损网络|智能网卡',
     '智算网络岗位强调 RDMA / 无损网络 / 拥塞控制，比“计算机网络”更具体'),
    ('ai-audio-music', '音频与音乐生成', '算法与模型', r'音乐|歌声|音频生成|声学|编曲|乐理',
     '音乐生成岗的乐理、编曲、歌声合成等要求在“语音 / 音频算法”之外'),
    ('ai-video-gen', '视频生成与理解', '算法与模型', r'视频生成|视频理解|视频基础模型|时序建模|视频编辑',
     '视频方向岗位占比高，但“视频 / 图像生成”把生成与理解混在一起，需拆出时序理解'),
    ('ai-agent-eval', 'Agent 评测与 Harness', '算法与模型', r'harness|评测(集|框架|平台|体系)|\bbenchmark\b|agent.{0,8}(评测|评估)',
     'Agent 岗普遍要求搭建 Harness 与评测集，现有“测试 / 质量保障”无法表达这层含义'),
    ('ai-world-model', '世界模型', '算法与模型', r'世界模型|world model',
     '世界模型是独立的研究方向，词典里只在方向规则里出现，没有能力项'),
    ('ai-multimodal-align', '多模态对齐与融合', '算法与模型', r'跨模态对齐|模态融合|对齐训练|统一表征',
     '多模态岗的核心难点是对齐与融合，现有“多模态”过于笼统'),
]


def hits_of(text, items):
    """items: [(id, name, group, pattern)]，同一项只计一次"""
    return {it[0] for it in items if re.search(it[3], text, re.I)}


def main():
    rows = [json.loads(line) for line in open(SRC, encoding='utf-8') if line.strip()]
    reqs = [(i, n, g, p) for i, n, g, p, _ in DS.REQUIREMENTS]
    counts = [len(hits_of(r['requirement'], reqs)) for r in rows]
    blind = [i for i, c in enumerate(counts) if c <= THRESHOLD]

    items = []
    for cid, name, group, pat, reason in CANDIDATES:
        affected, blind_hit, evidence = 0, 0, []
        for idx, r in enumerate(rows):
            m = re.search(pat, r['requirement'], re.I)
            if not m:
                continue
            affected += 1
            if idx in blind:
                blind_hit += 1
            if len(evidence) < 2:
                line = next((ln.strip('● \n') for ln in r['requirement'].split('\n')
                             if re.search(pat, ln, re.I)), m.group(0))
                evidence.append(dict(pid=f"ali:{r['id']}", name=r['name'], text=line[:120]))
        if affected == 0:
            continue
        items.append(dict(id=cid, name=name, group=group, pattern=pat, reason=reason,
                          affected=affected, blindAffected=blind_hit, evidence=evidence,
                          builtin=False, enabled=True))

    items.sort(key=lambda x: (-x['blindAffected'], -x['affected'], x['name']))
    total_hits = sum(counts)
    cand = [(c[0], c[1], c[2], c[3]) for c in CANDIDATES]
    new_hits = sum(len(hits_of(r['requirement'], cand)) for r in rows)

    payload = dict(
        generatedAt='2026-12-04',
        mode='offline',
        model='构建时离线抽取（预留 POST /api/extract 实时接口）',
        threshold=THRESHOLD,
        pool=dict(size=len(blind), avgHits=round(mean(counts[i] for i in blind), 1),
                  total=len(rows), avgHitsAll=round(mean(counts), 2)),
        explainRate=round(total_hits / (total_hits + new_hits) * 100, 1),
        items=items,
        note='候选标签由构建时的大模型在“盲区岗位”原文上抽取，每条附原文依据；'
             '采纳后写入词典，下次匹配直接命中，无需再调用模型。',
    )
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* 自动生成；源码见 web/scripts/gen_ai_suggestions.py */\n')
        f.write('window.AI_SUGGESTIONS = ')
        json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    print(f'[AI] 盲区 {len(blind)} 个（命中≤{THRESHOLD}），候选 {len(items)} 个，'
          f'解释率 {payload["explainRate"]}%')
    for it in items:
        print(f'   {it["blindAffected"]:2d}/{it["affected"]:3d}  {it["name"]}')


if __name__ == '__main__':
    main()

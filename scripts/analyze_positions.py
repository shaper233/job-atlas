# -*- coding: utf-8 -*-
"""岗位方向分类 + 职位要求关键词频次统计，输出 data.json 供可视化报告使用"""
import pandas as pd, re, json, collections

SRC = '岗位信息-无硬性门槛为加分.csv'
df = pd.read_csv(SRC)
assert len(df) == 160

# ---------------- 1. 方向分类 ----------------
RULES = [
    ('芯片/硬件/嵌入式', [r'芯片', r'SoC', r'CIPU', r'RISC-V', r'DFT', r'固件', r'嵌入式',
                    r'硬件', r'处理器', r'软硬件结合']),
    ('AI Infra/推理编译', [r'Infra', r'推理引擎', r'编译器', r'编译', r'算子', r'KV ?Cache', r'MaaS',
                     r'框架软件', r'训练调度', r'训推', r'高性能计算库', r'分布式推理', r'网关',
                     r'推理系统', r'推理架构', r'网络', r'互联通信', r'存储', r'计算引擎', r'GPU']),
    ('Agent/智能体', [r'Agent', r'智能体', r'Agentic', r'Harness', r'RAG']),
    ('AI 安全', [r'安全', r'攻击', r'防御', r'逆向']),
    ('多模态与生成式', [r'多模态', r'跨模态', r'全模态', r'视频', r'图像', r'视觉', r'语音', r'音频',
                  r'音乐', r'AIGC', r'图形', r'世界模型', r'编解码', r'传输']),
    ('数据与大数据', [r'数据研发', r'数据科学家', r'大数据', r'数据库', r'数据湖', r'数据工程']),
    ('大模型算法与训练', [r'大模型', r'预训练', r'后训练', r'Post-training', r'RLHF', r'NLP', r'自然语言',
                   r'深度学习', r'机器学习', r'强化学习', r'评估系统', r'数据合成', r'药物基础模型',
                   r'多语言', r'具身']),
    ('搜索推荐广告与决策', [r'搜索', r'推荐', r'广告', r'运筹优化', r'供应链', r'决策', r'风控', r'需求预测']),
    ('技术服务/测试/运维', [r'SRE', r'运维', r'测试', r'评测', r'技术服务', r'技术运营', r'工程效能',
                     r'解决方案', r'交付', r'方案验证']),
]

OVERRIDE = {
    'AI驱动的RISC-V高性能编译优化方法 - 阿里星': 'AI Infra/推理编译',
    'AI知识工程师（KE）': '应用开发与平台工程',
}

def classify(name):
    if name in OVERRIDE:
        return OVERRIDE[name]
    for label, pats in RULES:
        for p in pats:
            if re.search(p, name, re.I):
                return label
    return '应用开发与平台工程'

df['方向'] = df['岗位名称'].apply(classify)

# ---------------- 2. 要求关键词词典 ----------------
# (展示名, 大类, 正则)
D = [
    # 编程语言
    ('Python', '编程语言', r'python'),
    ('C++ / C', '编程语言', r'c\+\+|c／c\+\+|[（(]?\bC\b[)）]?(?:/C\+\+)?'),
    ('Java', '编程语言', r'\bjava\b(?!script)'),
    ('Go / Golang', '编程语言', r'\bgolang\b|\bgo\b|GO语言'),
    ('JavaScript / TypeScript', '编程语言', r'javascript|typescript|\bjs\b|node\.?js'),
    ('Rust', '编程语言', r'\brust\b'),
    ('CUDA', '编程语言', r'cuda'),
    ('Verilog / VHDL', '编程语言', r'verilog|vhdl|systemverilog|硬件描述语言'),
    ('SQL', '编程语言', r'\bsql\b'),
    ('汇编', '编程语言', r'汇编'),
    ('MATLAB', '编程语言', r'matlab'),
    ('Shell / 脚本', '编程语言', r'\bshell\b|bash|脚本语言'),
    # 算法与模型
    ('大模型 / LLM', '算法与模型', r'大模型|\bllm\b|大语言模型|基础模型|foundation model'),
    ('Transformer 架构', '算法与模型', r'transformer|注意力机制|attention'),
    ('Agent / 智能体', '算法与模型', r'agent|智能体'),
    ('RAG 检索增强', '算法与模型', r'\brag\b|检索增强'),
    ('Prompt 工程', '算法与模型', r'prompt'),
    ('强化学习 / RL', '算法与模型', r'强化学习|reinforcement|\brl\b|rlhf|rlaif'),
    ('深度学习', '算法与模型', r'深度学习|deep learning'),
    ('机器学习', '算法与模型', r'机器学习|machine learning'),
    ('多模态', '算法与模型', r'多模态|跨模态|全模态|multimodal'),
    ('自然语言处理 NLP', '算法与模型', r'自然语言|nlp'),
    ('计算机视觉 CV', '算法与模型', r'计算机视觉|\bcv\b|图像处理|视觉'),
    ('模型训练 / 微调', '算法与模型', r'微调|\bsft\b|fine-?tun|模型训练|预训练|后训练|post-?training'),
    ('推理框架 vLLM 等', '算法与模型', r'vllm|sglang|tensorrt|ollama|推理框架|推理引擎'),
    ('模型压缩 / 量化', '算法与模型', r'模型压缩|量化|蒸馏|pruning'),
    ('知识图谱', '算法与模型', r'知识图谱|knowledge graph'),
    ('具身智能 / 机器人', '算法与模型', r'具身|机器人|\bros\b|vla'),
    ('语音 / 音频算法', '算法与模型', r'语音|音频|asr|\btts\b|声学'),
    ('视频 / 图像生成', '算法与模型', r'视频生成|图像生成|扩散模型|diffusion|aigc|生成模型'),
    # 工程基础
    ('数据结构与算法', '工程基础', r'数据结构|算法基础|算法和数据结构'),
    ('操作系统', '工程基础', r'操作系统|\bos\b|内核'),
    ('计算机网络', '工程基础', r'计算机网络|网络协议|\btcp\b|http'),
    ('数据库', '工程基础', r'数据库|mysql|redis|mongodb|nosql'),
    ('分布式系统', '工程基础', r'分布式'),
    ('Linux', '工程基础', r'linux|unix'),
    ('K8s / 容器 / 云原生', '工程基础', r'kubernetes|\bk8s\b|容器|docker|云原生|微服务'),
    ('编译原理 / 编译器', '工程基础', r'编译原理|编译器|编译优化|compiler'),
    ('体系结构 / 硬件设计', '工程基础', r'体系结构|微架构|数字电路|rtl|asic|芯片设计'),
    ('系统设计 / 架构能力', '工程基础', r'系统设计|架构设计|架构能力|设计模式'),
    ('性能优化 / 高并发', '工程基础', r'性能优化|高并发|低延迟|吞吐|性能分析'),
    ('代码工程能力', '工程基础', r'代码质量|编码能力|工程能力|工程实践|coding|代码规范'),
    ('测试 / 质量保障', '工程基础', r'测试|质量保障|自动化测试'),
    ('开源贡献', '工程基础', r'开源|github|社区贡献'),
    ('论文阅读 / 发表', '工程基础', r'论文|paper|顶会|cvpr|neurips|icml|iclr|acl|sigcomm|isca'),
    ('英文文献能力', '工程基础', r'英文|cet-?6|cet6|英语'),
    ('沟通 / 协作 / 业务理解', '工程基础', r'沟通|协作|团队合作|业务理解|客户'),
    # 学历与专业
    ('博士学历', '学历专业', r'博士|ph\.?d'),
    ('硕士学历', '学历专业', r'硕士|研究生'),
    ('本科及以上', '学历专业', r'本科|学士'),
    ('计算机 / 软件 / AI 相关专业', '学历专业', r'计算机|软件工程|人工智能|电子|自动化|数学|统计|通信'),
]

def hits(text):
    t = str(text)
    res = set()
    for name, grp, pat in D:
        if re.search(pat, t, re.I):
            res.add(name)
    return res

df['_hits'] = df['清洗后职位要求'].apply(hits)
df['_hit_n'] = df['_hits'].apply(len)

# ---------------- 3. 汇总 ----------------
ORDER = ['Agent/智能体', '多模态与生成式', '大模型算法与训练', 'AI Infra/推理编译',
         '芯片/硬件/嵌入式', '搜索推荐广告与决策', 'AI 安全', '数据与大数据',
         '应用开发与平台工程', '技术服务/测试/运维']

counts = df['方向'].value_counts()
dirs = [d for d in ORDER if counts.get(d, 0) > 0]

# 每方向岗位数
dir_list = []
for d in dirs:
    sub = df[df['方向'] == d]
    dir_list.append({'name': d, 'n': int(len(sub)),
                     'avg_req': round(float(sub['_hit_n'].mean()), 1),
                     'positions': sub['岗位名称'].tolist()})

# 要求出现次数（全局 / 分方向）
req_global = []
for name, grp, pat in D:
    c = int(df['_hits'].apply(lambda s: name in s).sum())
    req_global.append({'name': name, 'group': grp, 'count': c,
                       'pct': round(c / len(df) * 100, 1)})
req_global.sort(key=lambda x: -x['count'])

matrix = {}
for d in dirs:
    sub = df[df['方向'] == d]
    n = len(sub)
    row = {}
    for name, grp, pat in D:
        c = int(sub['_hits'].apply(lambda s: name in s).sum())
        row[name] = {'count': c, 'pct': round(c / n * 100, 1)}
    matrix[d] = row

# 每方向 top 要求
dir_top = {}
for d in dirs:
    items = sorted(matrix[d].items(), key=lambda kv: (-kv[1]['count'], kv[0]))
    dir_top[d] = [{'name': k, 'count': v['count'], 'pct': v['pct']} for k, v in items[:16] if v['count'] > 0]

# 各方向优势项（相对全样本提升最大的要求）
lift = {}
for d in dirs:
    base = {x['name']: x['pct'] for x in req_global}
    cand = []
    for name, v in matrix[d].items():
        if v['count'] >= 2:
            cand.append({'name': name, 'pct': v['pct'],
                         'lift': round(v['pct'] - base[name], 1)})
    cand.sort(key=lambda x: -x['lift'])
    lift[d] = cand[:6]

groups = collections.OrderedDict()
for name, grp, pat in D:
    groups.setdefault(grp, 0)
    groups[grp] += 1

data = {
    'total': int(len(df)),
    'dirs': dir_list,
    'req_global': req_global,
    'matrix': matrix,
    'dir_top': dir_top,
    'lift': lift,
    'groups': list(groups.keys()),
    'n_req': len(D),
    'group_of': {name: grp for name, grp, pat in D},
    'order': dirs,
    'detail': [{'id': r['id'], 'name': r['岗位名称'], 'dir': r['方向'],
                'biz': r['在招业务集团'], 'loc': r['工作地点'],
                'req_n': int(r['_hit_n']), 'link': r['链接']}
               for _, r in df.iterrows()],
}
with open('viz_data.json', 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=1)

df[['岗位名称', '方向']].to_csv('岗位方向分类结果.csv', index=False, encoding='utf-8-sig')
print('方向分布：')
for x in dir_list:
    print(f"  {x['name']:<22} {x['n']:>3} 个   平均命中要求 {x['avg_req']}")
print('\n全局 TOP15：')
for x in req_global[:15]:
    print(f"  {x['name']:<24} {x['count']:>3} ({x['pct']}%)")
print('\n已写出 viz_data.json / 岗位方向分类结果.csv')

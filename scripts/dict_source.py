# -*- coding: utf-8 -*-
"""词典与方向规则的唯一真源（Python 侧）。

build_data.py 会把这里的内容编译成 web/assets/js/data/dictionary.js，
前端运行时再叠加用户在「词典管理」里的改动（localStorage）。
正则与既有 analyze_positions.py 完全一致，保证数字能对上。
"""

# ---------------------------------------------------------------- 方向
# slug 用于 URL，colore 用于图表，desc 用于画像卡片
DIRECTIONS = [
    dict(slug='agent', name='Agent/智能体', en='Agent / LLM Application', color='#1f1d1a',
         desc='智能体框架、工具调用、多智能体协作与 Agentic 模型训练。'),
    dict(slug='multimodal', name='多模态与生成式', en='Multimodal & Generative', color='#8c3f16',
         desc='视频、图像、语音、音乐、3D 与跨模态的理解与生成。'),
    dict(slug='llm', name='大模型算法与训练', en='LLM Algorithm & Training', color='#c0601f',
         desc='基础模型预训练 / 后训练、RLHF、NLP 与机器学习算法。'),
    dict(slug='infra', name='AI Infra/推理编译', en='AI Infra / Inference & Compiler', color='#a8802f',
         desc='推理引擎、编译器与算子、分布式训练、KV Cache 与存储网络。'),
    dict(slug='chip', name='芯片/硬件/嵌入式', en='Chip / Hardware / Embedded', color='#96574e',
         desc='AI 芯片 / SoC / CIPU / RISC-V、体系结构、固件与 EDA 验证。'),
    dict(slug='searchrec', name='搜索推荐广告与决策', en='Search·Rec·Ads & Decision', color='#566b45',
         desc='搜推广算法、运筹优化、供应链预测与商业化风控。'),
    dict(slug='security', name='AI 安全', en='AI Security', color='#3d5a5f',
         desc='大模型攻防、内容安全、智能体安全与终端逆向。'),
    dict(slug='data', name='数据与大数据', en='Data & Big Data', color='#877152',
         desc='数据研发、数据科学、湖仓一体与 AI 数据基础设施。'),
    dict(slug='appdev', name='应用开发与平台工程', en='App & Platform Engineering', color='#6b5a66',
         desc='AI 应用开发、全栈 / 前后端 / 客户端与平台解决方案。'),
    dict(slug='tech', name='技术服务/测试/运维', en='Tech Service / QA / SRE', color='#6e6a62',
         desc='SRE、运维、测试开发、产品评测、工程效能与技术服务。'),
]

# ---------------------------------------------------------------- 方向规则
# 有序，先命中先归类；仅对岗位名称做 re.search
DIR_RULES = [
    dict(id='dir-chip', direction='芯片/硬件/嵌入式', patterns=[
        r'芯片', r'SoC', r'CIPU', r'RISC-V', r'DFT', r'固件', r'嵌入式', r'硬件', r'处理器',
        r'软硬件结合']),
    dict(id='dir-infra', direction='AI Infra/推理编译', patterns=[
        r'Infra', r'推理引擎', r'编译器', r'编译', r'算子', r'KV ?Cache', r'MaaS', r'框架软件',
        r'训练调度', r'训推', r'高性能计算库', r'分布式推理', r'网关', r'推理系统', r'推理架构',
        r'网络', r'互联通信', r'存储', r'计算引擎', r'GPU']),
    dict(id='dir-agent', direction='Agent/智能体', patterns=[
        r'Agent', r'智能体', r'Agentic', r'Harness', r'RAG']),
    dict(id='dir-security', direction='AI 安全', patterns=[r'安全', r'攻击', r'防御', r'逆向']),
    dict(id='dir-multimodal', direction='多模态与生成式', patterns=[
        r'多模态', r'跨模态', r'全模态', r'视频', r'图像', r'视觉', r'语音', r'音频', r'音乐',
        r'AIGC', r'图形', r'世界模型', r'编解码', r'传输']),
    dict(id='dir-data', direction='数据与大数据', patterns=[
        r'数据研发', r'数据科学家', r'大数据', r'数据库', r'数据湖', r'数据工程']),
    dict(id='dir-llm', direction='大模型算法与训练', patterns=[
        r'大模型', r'预训练', r'后训练', r'Post-training', r'RLHF', r'NLP', r'自然语言',
        r'深度学习', r'机器学习', r'强化学习', r'评估系统', r'数据合成', r'药物基础模型',
        r'多语言', r'具身']),
    dict(id='dir-searchrec', direction='搜索推荐广告与决策', patterns=[
        r'搜索', r'推荐', r'广告', r'运筹优化', r'供应链', r'决策', r'风控', r'需求预测']),
    dict(id='dir-tech', direction='技术服务/测试/运维', patterns=[
        r'SRE', r'运维', r'测试', r'评测', r'技术服务', r'技术运营', r'工程效能',
        r'解决方案', r'交付', r'方案验证']),
    dict(id='dir-appdev', direction='应用开发与平台工程', patterns=[]),  # 兜底
]

# 岗位名精确覆盖（历史脚本里就这两条）
DIR_OVERRIDES = {
    'AI驱动的RISC-V高性能编译优化方法 - 阿里星': 'AI Infra/推理编译',
    'AI知识工程师（KE）': '应用开发与平台工程',
}

# ---------------------------------------------------------------- 51 项要求
# (id, 展示名, 大类, 正则, 口径说明)
REQUIREMENTS = [
    # 编程语言 12
    ('lang-python', 'Python', '编程语言', r'python', '出现 Python 即计入，含 Python 生态工具链'),
    ('lang-cpp', 'C++ / C', '编程语言', r'c\+\+|c／c\+\+|[（(]?\bC\b[)）]?(?:/C\+\+)?', 'C++ / C / C 语言'),
    ('lang-java', 'Java', '编程语言', r'\bjava\b(?!script)', '排除 JavaScript'),
    ('lang-go', 'Go / Golang', '编程语言', r'\bgolang\b|\bgo\b|GO语言', '含 Golang 写法'),
    ('lang-js', 'JavaScript / TypeScript', '编程语言', r'javascript|typescript|\bjs\b|node\.?js', '前端与 Node 技术栈'),
    ('lang-rust', 'Rust', '编程语言', r'\brust\b', ''),
    ('lang-cuda', 'CUDA', '编程语言', r'cuda', '含 CUDA 编程与算子开发'),
    ('lang-verilog', 'Verilog / VHDL', '编程语言', r'verilog|vhdl|systemverilog|硬件描述语言', '硬件描述语言'),
    ('lang-sql', 'SQL', '编程语言', r'\bsql\b', ''),
    ('lang-asm', '汇编', '编程语言', r'汇编', ''),
    ('lang-matlab', 'MATLAB', '编程语言', r'matlab', ''),
    ('lang-shell', 'Shell / 脚本', '编程语言', r'\bshell\b|bash|脚本语言', ''),
    # 算法与模型 18
    ('model-llm', '大模型 / LLM', '算法与模型', r'大模型|\bllm\b|大语言模型|基础模型|foundation model', '含基础模型 / Foundation Model'),
    ('model-transformer', 'Transformer 架构', '算法与模型', r'transformer|注意力机制|attention', '含注意力机制'),
    ('model-agent', 'Agent / 智能体', '算法与模型', r'agent|智能体', ''),
    ('model-rag', 'RAG 检索增强', '算法与模型', r'\brag\b|检索增强', ''),
    ('model-prompt', 'Prompt 工程', '算法与模型', r'prompt', '含提示词编写与调优'),
    ('model-rl', '强化学习 / RL', '算法与模型', r'强化学习|reinforcement|\brl\b|rlhf|rlaif', '含 RLHF / RLAIF'),
    ('model-dl', '深度学习', '算法与模型', r'深度学习|deep learning', ''),
    ('model-ml', '机器学习', '算法与模型', r'机器学习|machine learning', ''),
    ('model-multimodal', '多模态', '算法与模型', r'多模态|跨模态|全模态|multimodal', ''),
    ('model-nlp', '自然语言处理 NLP', '算法与模型', r'自然语言|nlp', ''),
    ('model-cv', '计算机视觉 CV', '算法与模型', r'计算机视觉|\bcv\b|图像处理|视觉', '含视觉类表述'),
    ('model-finetune', '模型训练 / 微调', '算法与模型', r'微调|\bsft\b|fine-?tun|模型训练|预训练|后训练|post-?training', '含预训练 / 后训练 / SFT'),
    ('model-inference', '推理框架 vLLM 等', '算法与模型', r'vllm|sglang|tensorrt|ollama|推理框架|推理引擎', ''),
    ('model-compress', '模型压缩 / 量化', '算法与模型', r'模型压缩|量化|蒸馏|pruning', ''),
    ('model-kg', '知识图谱', '算法与模型', r'知识图谱|knowledge graph', ''),
    ('model-embodied', '具身智能 / 机器人', '算法与模型', r'具身|机器人|\bros\b|vla', ''),
    ('model-speech', '语音 / 音频算法', '算法与模型', r'语音|音频|asr|\btts\b|声学', ''),
    ('model-videogen', '视频 / 图像生成', '算法与模型', r'视频生成|图像生成|扩散模型|diffusion|aigc|生成模型', ''),
    # 工程基础 17
    ('eng-algo', '数据结构与算法', '工程基础', r'数据结构|算法基础|算法和数据结构', ''),
    ('eng-os', '操作系统', '工程基础', r'操作系统|\bos\b|内核', ''),
    ('eng-network', '计算机网络', '工程基础', r'计算机网络|网络协议|\btcp\b|http', ''),
    ('eng-db', '数据库', '工程基础', r'数据库|mysql|redis|mongodb|nosql', ''),
    ('eng-distributed', '分布式系统', '工程基础', r'分布式', ''),
    ('eng-linux', 'Linux', '工程基础', r'linux|unix', ''),
    ('eng-k8s', 'K8s / 容器 / 云原生', '工程基础', r'kubernetes|\bk8s\b|容器|docker|云原生|微服务', ''),
    ('eng-compiler', '编译原理 / 编译器', '工程基础', r'编译原理|编译器|编译优化|compiler', ''),
    ('eng-arch', '体系结构 / 硬件设计', '工程基础', r'体系结构|微架构|数字电路|rtl|asic|芯片设计', ''),
    ('eng-sysdesign', '系统设计 / 架构能力', '工程基础', r'系统设计|架构设计|架构能力|设计模式', ''),
    ('eng-perf', '性能优化 / 高并发', '工程基础', r'性能优化|高并发|低延迟|吞吐|性能分析', ''),
    ('eng-code', '代码工程能力', '工程基础', r'代码质量|编码能力|工程能力|工程实践|coding|代码规范', ''),
    ('eng-testing', '测试 / 质量保障', '工程基础', r'测试|质量保障|自动化测试', ''),
    ('eng-oss', '开源贡献', '工程基础', r'开源|github|社区贡献', ''),
    ('eng-paper', '论文阅读 / 发表', '工程基础', r'论文|paper|顶会|cvpr|neurips|icml|iclr|acl|sigcomm|isca', '阅读类与发表类合并计数'),
    ('eng-english', '英文文献能力', '工程基础', r'英文|cet-?6|cet6|英语', ''),
    ('eng-comm', '沟通 / 协作 / 业务理解', '工程基础', r'沟通|协作|团队合作|业务理解|客户', ''),
    # 学历专业 4
    ('edu-phd', '博士学历', '学历专业', r'博士|ph\.?d', ''),
    ('edu-master', '硕士学历', '学历专业', r'硕士|研究生', ''),
    ('edu-bachelor', '本科及以上', '学历专业', r'本科|学士', ''),
    ('edu-major', '计算机 / 软件 / AI 相关专业', '学历专业', r'计算机|软件工程|人工智能|电子|自动化|数学|统计|通信', '专业口径较宽，命中率高'),
]

GROUPS = ['编程语言', '算法与模型', '工程基础', '学历专业']
GROUP_COLORS = {
    '编程语言': '#1f1d1a',
    '算法与模型': '#c0601f',
    '工程基础': '#566b45',
    '学历专业': '#9c9284',
}

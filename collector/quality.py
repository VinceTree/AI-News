"""Explainable editorial evidence and transient near-duplicate sketches. Never returns body text."""
import re
import zlib
from vendor.datatrove_text import find_duplicates
from vendor.data_juicer_text import _iter_word_shingles

WEIGHTS = {
    "research": (30, 25, 25, 10, 5, 5),
    "engineering": (15, 20, 20, 25, 15, 5),
    "tutorial": (10, 15, 15, 30, 25, 5),
    "survey": (15, 25, 20, 5, 10, 25),
}
DIMENSIONS = ("originality", "depth", "evidence", "replication", "utility", "structure")


def assess(title, text, links, code):
    body = text[:80000].casefold()
    heading = title.casefold()
    def has(pattern):
        return bool(re.search(pattern, body))
    def about(pattern):
        return bool(re.search(pattern, heading))
    def grade(*signals):
        return round(100 * sum(map(bool, signals)) / len(signals))
    urls = set(links)
    source = any(re.search(r"arxiv\.org|aclanthology\.org|openreview\.net|doi\.org|proceedings\.", x) for x in urls)
    repo = any(re.search(r"github\.com/[^/]+/[^/#?]+|huggingface\.co/\w+/", x) for x in urls)
    experiment = has(r"experiment|evaluation|benchmark|实测|实验|测试|実験|평가")
    compare = has(r"ablation|versus|compared (?:with|to)|baseline|control group|对照|消融|对比|基线|比較|비교")
    numbers = has(r"\b\d+(?:\.\d+)?\s*(?:%|gb\b|ms\b|seconds|tokens|samples|instances|examples|次|秒|分钟|条|倍|毫秒)")
    limits = has(r"limitations?|failure|caveat|downside|trade[- ]?off|drawback|bottleneck|局限|失败|代价|瓶颈|权衡|缺点|落とし穴")
    personal = has(r"\b(?:i|we) (?:trained|designed|built|implemented|found|measured|propose|ran|tested|collected|deployed)|我们(?:提出|发现|实现|设计|实验)|我(?:做了|复现|尝试|测了|测试|实现)|自作")
    setup = has(r"pip install|npm (?:ci|install)|configuration|hyperparameter|docker run|requirements|dependencies|参数配置|安装|运行环境|依赖|配置文件|バージョン")
    method = has(r"architecture|algorithm|gradient|complexity|implementation|mechanism|训练过程|算法|架构|原理|机制|实现细节|仕組み")
    deployment = has(r"production|latency|cost|throughput|memory|deployment|实际场景|落地|成本|生产环境|延迟|吞吐|显存|運用")
    sequence = has(r"\bstep [12]\b|第一步|第二步|手順|prerequisites|walkthrough|quickstart")
    verify = has(r"expected output|assert |test cases?|reproduce|replication|validation|复现|验证|验收|预期输出")
    conclusion = has(r"takeaways?|in summary|conclusions?|lessons|总结|结论|启示|まとめ")
    blocks = [s.strip() for s in body.splitlines() if len(s.strip()) >= 24]
    repeat = find_duplicates(blocks)[1] / max(1, sum(map(len, blocks)))
    if about(r"survey|overview|roundup|landscape|综述|全景|盘点|进展回顾|まとめ") or (len(urls)>=12 and source and not personal):
        kind="survey"
    elif about(r"tutorial|step.by.step|how to|walkthrough|guide to|教程|入门|实操|入門") or (sequence and setup):
        kind="tutorial"
    elif about(r"research|ablation|scaling law|theorem|研究|消融|定理") or (experiment and compare and (source or method) and not deployment):
        kind="research"
    else:
        kind="engineering"
    values = (
        grade(personal, personal and (experiment or code or repo), method or compare),
        grade(method, compare, limits, len(body) >= 1600),
        grade(experiment, numbers, compare, source or repo or len(urls)>=3),
        grade(code, repo, setup, verify),
        grade(deployment, limits or verify, personal or sequence or conclusion),
        grade(len(blocks)>=4, conclusion or sequence, len(urls)>=3, limits or compare),
    )
    flags=[]
    if repeat > .2:
        flags.append("repetition")
    if about(r"sponsored|paid placement|advertorial|软文|付费推广"):
        flags.append("sponsored")
    if len(body)<350:
        flags.append("short-extract")
    if not (experiment or code or source or repo or personal):
        flags.append("weak-evidence")
    score=round(sum(v*w for v,w in zip(values,WEIGHTS[kind]))/100)
    score=max(0,score-18*("repetition" in flags)-28*("sponsored" in flags)-10*("short-extract" in flags))
    signals=dict(zip(DIMENSIONS,values))
    # Hash only in memory. Use five-token windows for languages without spaces too.
    tokens=re.findall(r"[\u3400-\u9fff]|[a-zа-я0-9_]+|[^\W\d_]",body)[:8000]
    fingerprints=sorted({zlib.crc32(v) for v in _iter_word_shingles(tokens,5)})[:192] if len(tokens)>=90 else []
    return {"quality":{"kind":kind,"score":score,"signals":signals,"flags":flags},
            "sketch":fingerprints}

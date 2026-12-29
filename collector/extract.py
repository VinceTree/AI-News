"""Offline article and sitemap parsing. No network or credentials in the parser."""
import csv
import json
import re
import sys
from quality import assess
from pathlib import Path

from lxml import html
from trafilatura import bare_extraction
from trafilatura.sitemaps import parse_sitemap


def extract(item):
    url, body = item["url"], item["body"]
    if item["kind"] == "map":
        return parse_sitemap(body, url)[:12000]
    tree = html.fromstring(body, parser=html.HTMLParser(no_network=True))
    doc = bare_extraction(body, url=url, fast=True, include_comments=False,
                          include_tables=True, with_metadata=True)
    if not doc:
        return {}
    text = doc.text or ""
    canonical = tree.xpath('//link[@rel="canonical"]/@href')
    meta = tree.xpath('//meta[@property="article:published_time"]/@content')
    by = tree.xpath('//meta[@name="author"]/@content | //a[@rel="author"]/text()')
    refs = tree.xpath('//article//a[@href]/@href | //main//a[@href]/@href')
    code = bool(tree.xpath("//article//pre | //main//pre"))
    return {**assess(doc.title or "", text, refs[:120], code),
            "title": (doc.title or "")[:220], "author": (doc.author or "")[:150],
            "names": [n.strip()[:100] for n in by if n.strip()][:12],
            "canonical": canonical[0] if canonical else None,
            "published": meta[0] if meta else None, "dateHint": doc.date,
            "chars": len(text), "refs": refs[:120],
            "code": code,
            "signals": len(re.findall(r"(?i)benchmark|ablation|[0-9]+(?:[.][0-9]+)?%|baseline|replication|局限|对照|基线", text))}


def reading():
    file = Path(__file__).parent / "seeds/agentic-reading-list/reading_list.csv"
    with file.open(encoding="utf-8-sig", newline="") as src:
        return [{k: row[k] for k in ["url", "title", "source", "tier", "topic"]} for row in csv.DictReader(src)]


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    for line in sys.stdin:
        try:
            job = json.loads(line)
            answer = reading() if job["kind"] == "reading" else extract(job)
        except Exception:
            answer = None
        print(json.dumps(answer, ensure_ascii=False), flush=True)

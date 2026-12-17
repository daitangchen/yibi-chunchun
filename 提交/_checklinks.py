# -*- coding: utf-8 -*-
"""检查包内所有 markdown 的相对链接与图片是否存在"""
import os, re, io

PKG = os.environ.get("PKG", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "期末作业"))
IMG = re.compile(r"!\[[^\]]*\]\(([^)\s]+)")
LNK = re.compile(r"(?<!!)\[[^\]]*\]\(([^)\s]+)")

bad = miss = ok = 0
for root, _, files in os.walk(PKG):
    for f in files:
        if not f.endswith(".md"):
            continue
        p = os.path.join(root, f)
        txt = io.open(p, encoding="utf-8").read()
        for m in list(IMG.finditer(txt)) + list(LNK.finditer(txt)):
            t = m.group(1)
            if t.startswith(("http://", "https://", "mailto:", "#")):
                continue
            t = t.split("#")[0]
            full = os.path.normpath(os.path.join(root, t.replace("/", os.sep)))
            if os.path.exists(full):
                ok += 1
            else:
                if m.re.pattern.startswith("!") or t.lower().endswith((".png", ".jpg", ".jpeg", ".mp4")):
                    miss += 1
                    print(f"[图片缺失] {os.path.relpath(p, PKG)} -> {t}")
                else:
                    bad += 1
                    print(f"[链接缺失] {os.path.relpath(p, PKG)} -> {t}")
print(f"\n存在 {ok} / 图片缺失 {miss} / 链接缺失 {bad}")

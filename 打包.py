# -*- coding: utf-8 -*-
"""
打包.py —— 按《期末作业要求》把交付物组织成一个项目文件夹（package）并压缩

作业要求：四类材料分开为四份
  ① 项目说明书  ② 项目作品  ③ 介绍视频  ④ 个人信息文档

输出：
  <工作区>/一笔春城_期末作业/          （可直接浏览的文件夹）
  <工作区>/一笔春城_期末作业.zip        （提交用）
"""
import os, shutil, zipfile, time

WS = r"D:\JLU_subjects\AI and society"
NAME = "一笔春城_期末作业"
STAGE = os.path.join(WS, NAME)
ZIP = os.path.join(WS, NAME + ".zip")

SITE = os.path.join(WS, "一笔春城")
MEDIA_STORE = {".mp4", ".jpg", ".jpeg", ".png", ".zip", ".woff2"}


def cp(src, dst, rename=None):
    """dst 是目标目录；rename 是文件名，缺省沿用源文件名"""
    if rename is None:
        rename = os.path.basename(src.rstrip("\\/"))
    dst = os.path.join(dst, rename)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if os.path.isdir(src):
        if os.path.exists(dst):
            shutil.rmtree(dst)
        shutil.copytree(src, dst)
    else:
        shutil.copy2(src, dst)
    return dst


def main():
    # ---------- 清空 ----------
    if os.path.exists(STAGE):
        shutil.rmtree(STAGE)
    if os.path.exists(ZIP):
        os.remove(ZIP)
    os.makedirs(STAGE)

    # ---------- 00 入口 ----------
    cp(os.path.join(WS, "提交", "00_先看这里.md"), STAGE)

    # ---------- 01 项目说明书 ----------
    d01 = os.path.join(STAGE, "01_项目说明书")
    cp(os.path.join(SITE, "docs", "01_项目说明书.md"), d01, "项目说明书.md")
    cp(os.path.join(SITE, "docs", "02_提示词日志.md"), d01, "附A_提示词与调试日志.md")
    cp(os.path.join(SITE, "docs", "04_视频分镜.md"), d01, "附B_视频分镜.md")
    cp(os.path.join(SITE, "docs", "images"), d01, "images")

    # 过程资料：保留原文件名，让文档之间的相对链接继续有效
    dapp = os.path.join(d01, "附录_过程资料")
    os.makedirs(dapp, exist_ok=True)
    for f in ["01_作业要求解读.md", "02_大冬会视觉资料盘点.md",
              "03_项目选题提案.md", "04_工程方案_一笔春城.md",
              "课程期末作业要求.txt"]:
        cp(os.path.join(WS, f), dapp, f)
    cp(os.path.join(WS, "原型"), dapp, "原型")
    cp(os.path.join(WS, "素材"), dapp, "素材")

    # ---------- 02 项目作品 ----------
    d02 = os.path.join(STAGE, "02_项目作品")
    os.makedirs(d02, exist_ok=True)
    for item in ["index.html", "css", "js", "assets"]:
        cp(os.path.join(SITE, item), d02, item)
    cp(os.path.join(WS, "提交", "02_项目作品_使用说明.md"), d02, "使用说明.md")

    # ---------- 03 介绍视频 ----------
    d03 = os.path.join(STAGE, "03_介绍视频")
    cp(os.path.join(WS, "视频", "一笔春城-介绍.mp4"), d03)
    cp(os.path.join(WS, "视频", "poster.jpg"), d03, "封面.jpg")

    # ---------- 04 个人信息 ----------
    d04 = os.path.join(STAGE, "04_个人信息")
    cp(os.path.join(SITE, "docs", "03_分工与个人说明.md"), d04, "个人信息与分工.md")

    # ---------- 统计 ----------
    n, total = 0, 0
    for root, _, files in os.walk(STAGE):
        for f in files:
            n += 1
            total += os.path.getsize(os.path.join(root, f))
    print(f"文件夹：{n} 个文件，{total/1024/1024:.1f} MB")

    # ---------- 压缩（媒体文件不压缩，直接 store） ----------
    t0 = time.time()
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for root, dirs, files in os.walk(STAGE):
            dirs.sort()
            for f in sorted(files):
                full = os.path.join(root, f)
                arc = os.path.relpath(full, WS).replace("\\", "/")
                ct = zipfile.ZIP_STORED if os.path.splitext(f)[1].lower() in MEDIA_STORE else zipfile.ZIP_DEFLATED
                z.write(full, arc, compress_type=ct)
    print(f"压缩包：{ZIP}")
    print(f"        {os.path.getsize(ZIP)/1024/1024:.1f} MB，用时 {time.time()-t0:.1f}s")

    # ---------- 校验 ----------
    with zipfile.ZipFile(ZIP) as z:
        bad = z.testzip()
        names = z.namelist()
        print(f"校验：{len(names)} 条目，损坏={bad or '无'}")
        tops = sorted({x.split('/')[1] for x in names if x.count('/') >= 1})
        print("顶层：", " / ".join(tops))


if __name__ == "__main__":
    main()

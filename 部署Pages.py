# -*- coding: utf-8 -*-
"""
部署Pages.py —— 把 `一笔春城/` 推到 gh-pages 分支，让 GitHub Pages 发布

用法：  python 部署Pages.py
        python 部署Pages.py --dry-run       只看会发什么，不推送

前置：本机已登录 gh（git 凭据走 gh auth git-credential）。
发布地址： https://daitangchen.github.io/yibi-chunchun/
"""
import os, shutil, stat, subprocess, sys, tempfile


def rm_readonly(func, path, exc):
    """git 的 object 文件是只读的，Windows 下 rmtree 会报 PermissionError"""
    os.chmod(path, stat.S_IWRITE)
    func(path)

WS = r"D:\JLU_subjects\AI and society"
SITE = os.path.join(WS, "一笔春城")
REMOTE = "https://github.com/daitangchen/yibi-chunchun.git"
BRANCH = "gh-pages"
ITEMS = ["index.html", "css", "js", "assets"]     # 只发布站点，不带 docs/ 与 README


def run(*args, cwd=None):
    r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="ignore")
    if r.returncode != 0:
        print(" ".join(args))
        print(r.stderr[-800:])
        raise SystemExit(1)
    return r.stdout.strip()


def main():
    dry = "--dry-run" in sys.argv
    tmp = os.path.join(tempfile.gettempdir(), "ghpages-build")
    if os.path.exists(tmp):
        shutil.rmtree(tmp, onerror=rm_readonly)
    os.makedirs(tmp)

    for it in ITEMS:
        src = os.path.join(SITE, it)
        dst = os.path.join(tmp, it)
        if os.path.isdir(src):
            shutil.copytree(src, dst)
        else:
            shutil.copy2(src, dst)

    open(os.path.join(tmp, ".nojekyll"), "w").close()

    run("git", "init", "-b", BRANCH, "-q", cwd=tmp)
    run("git", "add", "-A", cwd=tmp)
    an = os.environ.get("GIT_AUTHOR_NAME", "author")
    ae = os.environ.get("GIT_AUTHOR_EMAIL", "author@example.com")
    run("git", "-c", "user.name=" + an, "-c", "user.email=" + ae,
        "commit", "-q", "-m", "deploy: 一笔春城 站点（来自 main:一笔春城/）", cwd=tmp)

    print("待发布：", run("git", "log", "--oneline", "-1", cwd=tmp))
    if dry:
        print("dry-run，不推送")
        return

    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    r = subprocess.run(["git", "push", "-f", REMOTE, BRANCH], cwd=tmp, env=env,
                       capture_output=True, text=True, encoding="utf-8", errors="ignore")
    print(r.stderr.strip()[-400:])
    if r.returncode != 0:
        raise SystemExit("推送失败")
    print("已推送。约 30 秒后生效：https://daitangchen.github.io/yibi-chunchun/")


if __name__ == "__main__":
    main()

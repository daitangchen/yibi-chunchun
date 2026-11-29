# -*- coding: utf-8 -*-
"""
《一笔春城》核心算法验证原型  v2
=========================================================================
验证三件事：
  1. 笔（Brush）：中心线 + 宽度剖面 + 起收笔规则  →  "春长笔"笔画
  2. 骨（Rig）：关节坐标/角度数据  →  世界坐标骨架
  3. 同源：同一具骨架 → 裸骨 / 笔画 / 填充 三种身体

产出：素材/概念验证-笔与骨.png
说明：方案验证用的一次性原型，不是项目代码。
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SS = 2                                   # 超采样倍率
FONT_B = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_R = r"C:\Windows\Fonts\msyh.ttc"
def fnt(sz, bold=True):
    return ImageFont.truetype(FONT_B if bold else FONT_R, sz)

INK   = (16, 26, 46)
BLUE  = (24, 106, 189)
RED   = (195, 44, 58)
GREY  = (138, 154, 174)
LIGHT = (226, 234, 244)
BG    = (250, 251, 253)

# ================================================================ 1. 笔
def bezier(p0, p1, p2, p3, n=200):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = (np.array(p, dtype=float) for p in (p0, p1, p2, p3))
    return ((1-t)**3)*p0 + 3*((1-t)**2)*t*p1 + 3*(1-t)*(t**2)*p2 + (t**3)*p3

def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)

def width_profile(t, w, entry=1.0, exit_="taper", tail=0.0):
    """书法宽度剖面：起笔顿、中段匀、收笔尖/挑"""
    base = 0.88 + 0.12*np.cos(t*np.pi*1.15)
    w_ = w*base + 0.62*w*entry*(1.0 - smoothstep(t/0.10))
    if exit_ == "taper":
        w_ = w_*(1.0 - 0.88*smoothstep((t-0.62)/0.38))
    elif exit_ == "flick":
        w_ = w_*(1.0 - 0.50*smoothstep((t-0.70)/0.30))
        w_ = w_ + tail*w*np.exp(-((t-0.96)/0.045)**2)
    return np.maximum(w_, 0.5)

def outline(P, W, asym=0.18):
    g = np.gradient(P, axis=0)
    g /= (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
    nrm = np.stack([-g[:, 1], g[:, 0]], axis=1)
    left  = P + nrm*(W*(1+asym))[:, None]
    right = P - nrm*(W*(1-asym))[:, None]
    return np.vstack([left, right[::-1]])

def stroke(d, P, w, entry=1.0, exit_="taper", asym=0.18, tail=0.0,
           color=INK, cap=True, k=SS):
    P = np.asarray(P, dtype=float)
    t = np.linspace(0, 1, len(P))
    W = width_profile(t, w, entry, exit_, tail)/2.0
    poly = outline(P, W, asym)
    d.polygon([(float(x)*k, float(y)*k) for x, y in poly], fill=color)
    if cap:
        c, r = P[0], W[0]*1.03
        d.ellipse([(c[0]-r)*k, (c[1]-r)*k, (c[0]+r)*k, (c[1]+r)*k], fill=color)

def dots(d, P, color=RED, r=2.0, step=7, k=SS):
    for p in np.asarray(P)[::step]:
        d.ellipse([(p[0]-r)*k, (p[1]-r)*k, (p[0]+r)*k, (p[1]+r)*k], fill=color)

# ================================================================ 2. 骨
def bones(d, joints, segs, mode="brush", scale=1.0, origin=(0, 0), color=INK, k=SS):
    for a, b, w in segs:
        pa = np.array(joints[a])*scale + np.array(origin)
        pb = np.array(joints[b])*scale + np.array(origin)
        if mode == "line":
            d.line([(pa[0]*k, pa[1]*k), (pb[0]*k, pb[1]*k)],
                   fill=color, width=max(2, int(1.4*k)))
        else:
            m = (pa+pb)/2
            cv = bezier(pa, pa*0.64+m*0.36, pb*0.64+m*0.36, pb, 70)
            if mode == "brush":
                stroke(d, cv, w*scale, entry=0.5, exit_="taper", asym=0.15, color=color, k=k)
            else:                                   # fill
                stroke(d, cv, w*scale*1.62, entry=0.22, exit_="taper", asym=0.08, color=color, k=k)

def joint_dots(d, joints, scale=1.0, origin=(0, 0), color=RED, r=3.0, k=SS):
    for p in joints.values():
        q = np.array(p)*scale + np.array(origin)
        d.ellipse([(q[0]-r)*k, (q[1]-r)*k, (q[0]+r)*k, (q[1]+r)*k], fill=color)

# ================================================================ 3. 姿态库
POSES = {
 "速度滑冰": dict(
   j={"head":(.63,.19),"neck":(.595,.28),"sh":(.525,.305),"hip":(.35,.44),
      "ka":(.505,.615),"aa":(.59,.795),
      "kb":(.26,.625),"ab":(.11,.775),
      "el":(.63,.42),"hl":(.76,.48),
      "er":(.41,.35),"hr":(.25,.29)},
   b=[("neck","head",.032),("sh","neck",.058),("hip","sh",.088),
      ("hip","ka",.062),("ka","aa",.048),
      ("hip","kb",.062),("kb","ab",.045),
      ("sh","el",.042),("el","hl",.033),
      ("sh","er",.042),("er","hr",.033)],
   p=[("blade",(.505,.818),(.673,.808)),
      ("blade",(.045,.795),(.178,.785))],
   track=[(.03,.90),(.30,.86),(.62,.875),(.97,.84)]),
 "单板滑雪": dict(
   j={"head":(.50,.18),"neck":(.50,.27),"sh":(.50,.292),"hip":(.475,.47),
      "ka":(.625,.612),"aa":(.665,.775),
      "kb":(.335,.612),"ab":(.295,.775),
      "el":(.675,.37),"hl":(.845,.33),
      "er":(.325,.36),"hr":(.155,.32)},
   b=[("neck","head",.031),("sh","neck",.055),("hip","sh",.082),
      ("hip","ka",.058),("ka","aa",.045),
      ("hip","kb",.058),("kb","ab",.045),
      ("sh","el",.040),("el","hl",.031),
      ("sh","er",.040),("er","hr",.031)],
   p=[("board",(.185,.845),(.812,.815))],
   track=[(.10,.93),(.38,.88),(.70,.90),(.96,.86)]),
 "冰壶": dict(
   j={"head":(.285,.315),"neck":(.305,.398),"sh":(.325,.42),"hip":(.465,.612),
      "ka":(.305,.622),"aa":(.245,.792),
      "kb":(.585,.662),"ab":(.705,.812),
      "el":(.245,.50),"hl":(.165,.58),
      "er":(.505,.46),"hr":(.655,.54)},
   b=[("neck","head",.030),("sh","neck",.052),("hip","sh",.080),
      ("hip","ka",.056),("ka","aa",.043),
      ("hip","kb",.056),("kb","ab",.043),
      ("sh","el",.039),("el","hl",.030),
      ("sh","er",.039),("er","hr",.030)],
   p=[("stone",(.132,.602))],
   track=[(.02,.885),(.30,.905),(.64,.885),(.98,.90)]),
}

def pose(d, name, box, mode="brush", skel=False, color=INK, track_color=LIGHT, k=SS):
    x0, y0, x1, y1 = box
    S = min(x1-x0, y1-y0)
    ox = x0 + (x1-x0-S)/2; oy = y0 + (y1-y0-S)/2
    P = POSES[name]
    tr = P.get("track")
    if tr:
        px = [p[0] for p in tr]; py = [p[1] for p in tr]
        u = np.linspace(0, 1, 140)
        cv = np.stack([ox+np.interp(u, np.linspace(0,1,len(px)), px)*S,
                       oy+np.interp(u, np.linspace(0,1,len(py)), py)*S], axis=1)
        stroke(d, cv, 0.014*S, entry=0.0, exit_="taper", asym=0.0, color=track_color, cap=False, k=k)
    bones(d, P["j"], P["b"], mode=mode, scale=S, origin=(ox, oy), color=color, k=k)
    for pr in P["p"]:
        if pr[0] == "stone":
            c = (ox+pr[1][0]*S, oy+pr[1][1]*S); r = 0.045*S
            d.ellipse([(c[0]-r)*k,(c[1]-r)*k,(c[0]+r)*k,(c[1]+r)*k],
                      outline=color, width=max(2, int(1.6*k)))
            d.ellipse([(c[0]-r*.5)*k,(c[1]-r*.5)*k,(c[0]+r*.5)*k,(c[1]+r*.5)*k], fill=color)
        else:
            a = (ox+pr[1][0]*S, oy+pr[1][1]*S)
            b = (ox+pr[2][0]*S, oy+pr[2][1]*S)
            cv = bezier(a, (a[0]*.7+b[0]*.3, a[1]+.010*S),
                        (a[0]*.3+b[0]*.7, b[1]+.010*S), b, 60)
            stroke(d, cv, 0.013*S, entry=0.2, exit_="taper", asym=0.0, color=color, cap=False, k=k)
    if skel:
        joint_dots(d, P["j"], scale=S, origin=(ox, oy), r=max(2.4, 0.009*S), k=k)

# ================================================================ 4. 画布
W, H = 2000, 1540
img = Image.new("RGB", (W*SS, H*SS), BG)
d = ImageDraw.Draw(img)

def T(x, y, s, size, bold=True, color=INK):
    d.text((x*SS, y*SS), s, font=fnt(int(size*SS), bold), fill=color)
def LN(x0, y0, x1, y1, color=LIGHT, w=2):
    d.line([(x0*SS, y0*SS), (x1*SS, y1*SS)], fill=color, width=max(1, int(w*SS)))
def BOX(b, color=LIGHT, w=1.6):
    d.rectangle([b[0]*SS, b[1]*SS, b[2]*SS, b[3]*SS], outline=color, width=max(1, int(w*SS)))

# ---- 标题
T(90, 62, "《一笔春城》 核心算法验证 · 笔 × 骨 × 身体", 50)
T(92, 126, "同一支笔（会徽笔势）+ 同一套骨架  →  单线图标 / 笔画图标 / 吉祥物，三者数据同源", 22, False, (96,116,140))
LN(90, 178, W-90, 178, LIGHT, 2.4)

# ---- A 一笔的解剖
T(90, 200, "A · 一笔的解剖", 27)
T(92, 240, "中心线 → 宽度剖面 → 起收笔：5 个参数决定全部笔意", 18, False, GREY)

# 主笔画
cv = bezier((170, 470), (330, 355), (560, 545), (800, 400), 260)
stroke(d, cv, 44, entry=1.0, exit_="flick", asym=0.20, tail=1.1)
dots(d, cv, RED, 1.7, 9)
T(170, 520, "① 中心线（骨架）", 17, False, RED)
T(170, 548, "半径由 ② 宽度剖面 决定，左右不对称 = 中锋/侧锋", 15, False, GREY)

# 宽度剖面图
gx, gy, gw, gh = 890, 300, 340, 150
LN(gx, gy+gh, gx+gw, gy+gh, LIGHT, 1.2)
LN(gx, gy, gx, gy+gh, LIGHT, 1.2)
t = np.linspace(0, 1, 300)
wp = width_profile(t, 44, 1.0, "flick", 1.1)
xs = gx + t*gw; ys = gy + gh - (wp/np.max(wp))*gh*0.92
d.line([(float(a)*SS, float(b)*SS) for a, b in zip(xs, ys)], fill=BLUE, width=int(2*SS))
T(gx, gy-30, "② 宽度剖面 w(t)", 17, False, BLUE)
T(gx, gy+gh+8, "起笔顿", 13, False, GREY)
T(gx+gw-46, gy+gh+8, "收笔挑", 13, False, GREY)

# 起收笔四例
T(890, 500, "③ 起收笔的四种基本式", 17, False, GREY)
caps = [("顿起", 1.5, "taper", 0.0), ("尖起", 0.0, "taper", 0.0),
        ("尖收", 0.6, "taper", 0.0), ("挑收", 0.6, "flick", 1.3)]
for i, (lb, en, ex, tl) in enumerate(caps):
    cx = 900 + i*88
    c2 = bezier((cx, 590), (cx+26, 566), (cx+48, 600), (cx+70, 574), 60)
    stroke(d, c2, 13, entry=en, exit_=ex, asym=0.16, tail=tl, cap=(en > 0.2))
    T(cx-4, 618, lb, 14, False, GREY)

# 三变体
T(1330, 300, "④ 同一中心线，只改参数", 17, False, GREY)
for i, (wd, ex, tl, lb) in enumerate([(22, "taper", 0.0, "轻 · 尖收"),
                                      (38, "flick", 0.9, "中 · 挑收"),
                                      (54, "flick", 1.5, "重 · 长挑")]):
    y = 360 + i*118
    c3 = bezier((1330, y), (1420, y-46), (1520, y+42), (1660, y-14), 90)
    stroke(d, c3, wd, entry=1.0, exit_=ex, asym=0.20, tail=tl)
    T(1680, y-14, lb, 15, False, GREY)

LN(90, 690, W-90, 690, LIGHT, 2.4)

# ---- B 同一副骨架，三种身体
T(90, 712, "B · 同一副骨架，三种身体", 27)
T(92, 752, "关节数据一个字都不变，只换渲染器 —— 这是图标与 IP 共用一套设计语言的工程条件", 18, False, GREY)
specs = [("line",    "裸骨 · 骨架即数据",  "36 份姿态 JSON，可加第 37 份", GREY),
         ("brush",   "笔画 · 春长笔",      "与会徽同一支笔",              INK),
         ("fill",    "填充 · 24px 仍可读", "通过可读性底线",              INK)]
for i, (mode, lb, sub, col) in enumerate(specs):
    x0 = 110 + i*600; y0 = 790; x1 = x0+545; y1 = 1150
    BOX((x0, y0, x1, y1))
    pose(d, "速度滑冰", (x0+30, y0+18, x1-30, y1-70), mode=mode, skel=(mode == "line"), color=col)
    T(x0+22, y1-58, lb, 19)
    T(x0+22, y1-30, sub, 15, False, GREY)

LN(90, 1180, W-90, 1180, LIGHT, 2.4)

# ---- C 十二式之三
T(90, 1202, "C · 十二式之三（同一支笔画成）", 27)
T(92, 1242, "骨架相同 → 笔相同 → 视觉血缘相同；不同项目只差关节角与器械槽", 18, False, GREY)
for i, name in enumerate(["速度滑冰", "单板滑雪", "冰壶"]):
    x0 = 110 + i*600; y0 = 1282; x1 = x0+545; y1 = 1500
    BOX((x0, y0, x1, y1))
    pose(d, name, (x0+20, y0+8, x0+340, y1-16))
    T(x0+360, y0+52, name, 20)
    T(x0+360, y0+86, ["疾行 · 前倾 · 长拖尾",
                      "侧身 · 屈膝 · 弧形场",
                      "低伏 · 前探 · 圆器"][i], 14, False, GREY)

img = img.resize((W, H), Image.LANCZOS)
img.save(r"D:\JLU_subjects\AI and society\素材\概念验证-笔与骨.png")
print("saved", img.size)

# 介绍视频 ·《一笔春城》

## 成品

| 文件 | 说明 |
|---|---|
| `一笔春城-介绍.mp4` | 1920×1080 / 24fps / 90 秒 / H.264，无声，全部信息上屏 |
| `poster.jpg` | 封面帧 |

## 它怎么来的

**不是录屏，是"按时间轴重放"**——页面本身没改一行代码，所有的滚动、点击、拖拽都由一个注入的导演脚本在指定时刻触发，再逐帧截图。

```
director.js  ──注入页面──►  window.__render(t)   把页面变成 t 时刻的确定状态
capture.js   ──CDP驱动───►  逐 t 截图             headless Chrome
ffmpeg       ────────────►  f00001.jpg…  ──►  mp4
```

这样做的好处是**帧精确**：第 n 帧永远等于 t=n/24 秒的状态，不受机器快慢影响，可以随时改时间轴重出片。

## 重新出片

```powershell
# 1. 建一个 ASCII 路径的目录联结（headless Chrome 对中文路径不友好）
New-Item -ItemType Junction -Path "$env:TEMP\siteprev" -Target "D:\JLU_subjects\AI and society\一笔春城"

# 2. 逐帧采集（约 3 分钟）
node tools/capture.js 24 90 "$env:TEMP\frames" 0 90

# 3. 编码
ffmpeg -y -framerate 24 -i "$env:TEMP\frames\f%05d.jpg" `
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p `
  -x264-params aq-mode=3 -movflags +faststart "一笔春城-介绍.mp4"
```

改时间轴：编辑 `tools/director.js` 里的 `CAPTIONS`（字幕）、`SCROLL_KF`（滚动关键帧）和 `apply(t)` 里的条件分支。

## 时间轴

见 [`../一笔春城/docs/04_视频分镜.md`](../一笔春城/docs/04_视频分镜.md)。

## 依赖

- Node.js ≥ 22（用到全局 `WebSocket`）
- Google Chrome（headless）
- ffmpeg

## 已知限制

- 无声。字幕承担全部信息，符合"无配音也要看懂"的要求。
- 页面用 `?cap=1` 打开，关闭了 CSS 动画以保证确定性；封面色环的逐枚点亮改由导演脚本逐帧控制。

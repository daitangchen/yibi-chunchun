# 介绍视频 ·《一笔春城》

## 成品

| 文件 | 说明 |
|---|---|
| `一笔春城-介绍.mp4` | 1920×1080 / 24fps / **3 分 40 秒** / H.264 + AAC 立体声 |
| `poster.jpg` | 封面帧 |
| `音频/我们在长春相遇.m4a` | 原始音轨（下载件，留档） |

## 音频

| 项 | 值 |
|---|---|
| 曲目 | 《我们在长春相遇》—— 长春 2027 第 33 届世界大学生冬季运动会推广曲 |
| 来源 | Bilibili `BV1Ea4e6YEqR`（UP 主 @长春团团） |
| 下载 | `yt-dlp -f bestaudio` → `音频/我们在长春相遇.m4a`（AAC 48 kHz 立体声，220.0 秒） |
| 处理 | `loudnorm I=-16:TP=-1.5:LRA=11`，淡入 1.5s，淡出 6s（从 214s 起） |
| 对位 | 音轨 220.1 秒，画面 220.0 秒（5280 帧 @24fps），严格等长 |

课程作业用途，已在片尾与文档中标注曲名与来源；版权归原权利人。

## 它怎么来的

**不是录屏，是"按时间轴重放"**——页面本身没改一行代码，所有的滚动、点击、拖拽、筛选都由一个注入的导演脚本在指定时刻触发，再逐帧截图。

```
director.js  ──注入页面──►  window.__render(t)   把页面变成 t 时刻的确定状态
capture.js   ──CDP驱动───►  逐 t 截图             headless Chrome
ffmpeg       ────────────►  f00001.jpg…5280  +  音轨  ──►  mp4
```

这样做的好处是**帧精确**：第 n 帧永远等于 t=n/24 秒的状态，不受机器快慢影响，可以随时改时间轴重出片。

## 重新出片

```powershell
# 1. 建一个 ASCII 路径的目录联结（headless Chrome 对中文路径不友好）
New-Item -ItemType Junction -Path "$env:TEMP\siteprev" -Target "D:\JLU_subjects\AI and society\一笔春城"

# 2. 逐帧采集（5280 帧，约 8 分钟）
node tools/capture.js 24 220 "$env:TEMP\frames220" 0 220

# 3. 音轨处理（响度 + 淡入淡出）
ffmpeg -y -i "音频/我们在长春相遇.m4a" `
  -af "loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=1.5,afade=t=out:st=214:d=6" `
  -c:a aac -b:a 192k -ar 48000 "$env:TEMP\audio_processed.m4a"

# 4. 合成（注意颜色范围转换：JPEG 是全范围，直接编会得到 yuvj420p）
ffmpeg -y -framerate 24 -i "$env:TEMP\frames220\f%05d.jpg" -i "$env:TEMP\audio_processed.m4a" `
  -vf "scale=in_range=full:out_range=tv:flags=lanczos" `
  -c:v libx264 -preset slow -crf 18 -profile:v high -level 4.1 -pix_fmt yuv420p `
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 `
  -x264-params aq-mode=3:aq-strength=1.0 `
  -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "一笔春城-介绍.mp4"
```

改时间轴：编辑 `tools/director.js` 里的 `CAPTIONS`（字幕）、`SCROLL_KF`（滚动关键帧）、`DETAILS` / `MODES` / `PALS` / `PAL_PICK`（详情、模式、吉祥物、伙伴区选择）和 `apply(t)` 里的滑块条件。

核对用：`node tools/probe-timeline.js 136 146 153 163 172` 打印这些时刻的一致性分与滑块值。

## 时间轴

见 [`../一笔春城/docs/04_视频分镜.md`](../一笔春城/docs/04_视频分镜.md)。

## 依赖

- Node.js ≥ 22（用到全局 `WebSocket`）
- Google Chrome（headless）
- ffmpeg
- yt-dlp（仅下载音频时需要，装在 `%TEMP%\ytdlp-pkg`）

## 已知限制

- 无配音。字幕承担全部信息；音乐只做氛围，不承载语义。
- 页面用 `?cap=1` 打开，关闭了 CSS 动画以保证确定性；封面色环的逐枚点亮改由导演脚本逐帧控制。
- 音乐为赛事推广曲，版权归原权利人，本项目仅作课程作业的非商业引用。

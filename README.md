# 风过雪岭 · 远行 2.0 · 四拍冲刺

下载 [风过雪岭.html](./风过雪岭.html)，用启用硬件加速的 Chrome 或 Edge 打开。游戏、模型、声音和 Three.js 都在这个文件中，离线可玩。网页托管版从 `dist/index.html` 启动。

![同一时间点的霜岚与赤鸢，左侧三拍快跑，右侧离鞍四拍冲刺](docs/gallop/comparison.jpg)

## 试试冲刺

封面点 **冲刺试骑**，先看一秒并肩快跑，再点按 **Shift**。骑手先收缰、离鞍前倾，马匹伸颈、后蹬，原先一同着地的斜对角两蹄分开，步态由三拍转为四拍。左下「续冲」亮起后再点一次，下一段会再次发力。按 **S** 提前收回快跑。按 **B** 可查看三匹马的羽毛数量与速度。

托管地址末尾加 `?scene=sprint&view=side` 进入并肩试骑，`?scene=sprint` 从后方跟随。两个入口和封面的试骑都会保留原存档。按 **M** 开声音，按 **V** 换机位。在 **Tab → 设置** 中可分别调整运动模糊和冲刺视野。[动作拆解与验收](docs/gallop.md) 说明马匹差异、回放方法和镜头设置。

## 直接试骑山脊

从封面点 **云海山脊**，或在骑行时按 **Tab** 选第七章。到岔路前按 **Q** 可在主脊与风铃小径之间切换。主脊经过最高点，东侧小径穿过薄雾，通往风铃石堆。按 **M** 听风铃。想先看一遍路线，选封面的 **山脊跟拍**，随时按 **C** 接管。

在托管地址末尾加 `?scene=ridge`、`?scene=chimes` 或 `?scene=ridge-film`，可分别试骑主脊、预选风铃小径、播放山脊跟拍。这三个入口暂时关闭自动存档，保护已有进度。通过「行记」返回封面，再开始普通骑行即可恢复自动存档。

详见 [山脊场景与实测](docs/ridge.md)。当前版本的自由骑行仍可能被部分低石挡住。遇到阻挡可以按 A / D 原地转向，或按 R 回到主路。[越障与后退设计](docs/obstacle-plan.md) 包含实测卡点、候选动作和验收用例，仍待实施。另有 [五页设计提案](docs/obstacle-plan.pdf) 和 [可导入的卡点回放](docs/ridge/stone-track.json)。

## 第一次骑行

- **启程骑行** 从牧场出发，沿路前往 8.4 公里外的营地。马匹自动循路。在途中回到封面或重新打开同一份游戏，可选择「续行」。
- **巡游** 用十二个镜头走过九章。**山脊跟拍** 从主脊入口取道风铃小径，在镜湖交回控制。**序章短片** 用九个镜头从草场跑到第一座湖。每段都长 60 秒，可以中途接管。
- **旅程地图** 可直接选择章节。要看马的步态，按 B 进入侧面机位，用 W、S 慢慢变速。按 J 轮换鬃毛、马尾和全身视角。
- **旅程音效** 默认静音。按 M 开启环境声，在设置中可另开配乐。

| 操作 | 快捷键 |
| --- | --- |
| 驻足、慢步、小跑、奔跑、快跑 | W / S 或上下方向键逐档变速 |
| 冲刺、续冲 | 点按 Shift 或羽毛按钮，快跑时也可再按 W / ↑ |
| 提前收回快跑，取消已排队的续冲 | S 或 ↓ |
| 离路转向、原地转身 | A / D 或左右方向键 |
| 自动循路进入山脊时，选择风铃小径或主脊 | Q 或画面中的路线按钮 |
| 返回当前进度对应的路面，恢复自动循路 | R |
| 开关行装，更换坐骑 / 骑手 | B，1 / 2 |
| 挥手、拍马颈、毛发特写 | F、G、J |
| 环视 / 调整距离 | 拖动画面 / 滚轮 |
| 随行、低机位、并肩、迎面、骑手视角、长焦、航拍、定点、运镜 | V 轮换 |
| 篝火附近添柴、唤犬、歇至天明 | E、L、N |
| 切换时段、环境声 | T、M |
| 接管演出、重播序章 | C |
| 摄影模式、行记、隐藏界面 | P、Tab、H |
| 暂停 / 继续、退出面板 | 空格、Esc |

触屏可用左右方向键、加减按钮、拖动和页面菜单。双击画面可恢复界面。自由骑行的边界为路线中心两侧各约 160 米，深水、树干、大石与围栏会挡路。停在草丛或浅滩几秒后，马匹会吃草或饮水。

## 行记

| 里程 | 地点 | 沿途所见 |
| --- | --- | --- |
| 0.00 km | 风起牧场 | 木栏、羊群与浅溪 |
| 0.91 km | 金色花海 | 花丛、蝴蝶、草浪 |
| 1.95 km | 白桦溪谷 | 白桦、阵雨和惊飞的鸟群 |
| 2.89 km | 云影长坡 | 雨后彩虹和并行的野马 |
| 4.12 km | 松林山道 | 林间雾与鹿 |
| 5.32 km | 雪岭之门 | 盘旋的鹰、积雪与风口 |
| 5.88 km | 云海山脊 | 两条山路、分层岩壁、云海、风铃石堆 |
| 6.33 km | 镜湖 | 湖岸、倒影与远山 |
| 7.61 km | 星夜营地 | 牧犬、毡房和篝火，8.40 km 到达终点 |

地图下方可展开「支路风景与篝火营地」。支路按章节依次通往风车牧场、山花蜂房、白桦小屋、风蚀石门、守林塔、雪岭经幡、风铃石堆、镜湖眺台和星灯长廊。选择地点会在附近驻足，W 起步，R 返回主路。进入篝火周围 16 米后可添柴、唤犬或歇至天明。休息后会按游戏内昼夜继续计时。

默认 30 分钟走完一个昼夜。设置中可选择固定时间、跟随本地时钟或跟随章节。想在日落时到达镜湖，选「跟随章节」。天气也可以单独指定。

**摄影** 会暂停模拟，保留人物和毛发当时的姿态。拖动环视、滚轮推拉，WASD 平移，Q / E 升降。调节镜头、焦点、景深、时刻和色调，可下载原画幅或 3840 × 2160 宽屏照片。照片保存在当前浏览器的相册里，移动 HTML 或清除站点数据可能导致旧记录不可见。

**回放** 保留最近三分钟的行程。可选 30、60 或 180 秒，时长不足时使用已有片段。支持原镜头、自动运镜、轨迹 JSON 导入导出和 WebM 逐帧导出。地图传送、重新启程或重播会开启新记录，重要片段请先下载。回放按记录恢复路线、镜头、姿态相位和天气，毛束、布料、动物和声音会按固定时间步从片段起点重新模拟。截取片段开始时的瞬态可能与连续骑行略有差别。

导出可选 720p、1080p、4K 以及每秒 24 或 30 帧。浏览器缺少 AudioEncoder 时只导出画面，缺少 VideoEncoder 时使用逐帧 WebP 的 VP8 数据，文件可能较大。长片会在内存中暂存。旧款 AMD CAICOS 曾在 4K 录像时发生图形设备故障。建议先保存轨迹，优先选择 720p。卡顿时将画质改为「流畅」。

## 部署到 Cloudflare Pages

在 [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/git-integration/) 导入 GitHub 仓库 `ider-zh/grassland-ride`，按下表填写[构建设置](https://developers.cloudflare.com/pages/configuration/build-configuration/)。

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Framework preset | `None` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | 留空，使用仓库根目录 |

仓库的 [`.node-version`](.node-version) 指定构建用的 [Node.js 版本](https://developers.cloudflare.com/pages/configuration/build-image/)。无需额外环境变量。只发布 `dist/`，其中包含首页和分开的六个模型。仓库根目录的 `风过雪岭.html` 是离线版，超过 Pages 的[单文件大小限制](https://developers.cloudflare.com/pages/platform/limits/)。

部署后，打开首页和 `/?scene=sprint&view=side`，按 **Shift** 试骑。也可以在本地构建后运行 `node tools/check-host.mjs https://你的项目名.pages.dev/`，核对线上资源和各个场景入口。

## 开发和校验

使用 Node.js 22 和 npm。游戏逻辑全部位于 `src/**/*.ts`，按 strict 模式编译。渲染器另有 GLSL 和 WGSL 着色器。浏览器测试、资源制作和发布工具放在 `tests`、`tools`，可使用 JavaScript。两种发布包都由 Vite 和锁定的 Three.js 0.180.0 构建。

```sh
npm ci
npm run dev
npm run build
npx playwright-core install chromium firefox webkit
npm run test:browser
npm run test:rig
npm run test:effects
npm run test:shutter
npm run test:gpu
npm run test:engines
```

单独测试冲刺可运行 `npm run test:sprint`。设置 `RENDERER=webgpu` 可选用 WebGPU，`SPRINT_PROOFS` 指定截图目录。`RIDE_URL` 可指向已托管的玩家页面。运行 `node tools/check-host.mjs http://HOST:PORT/` 可核对托管资源。

`GAIT_PROOF=frames-proof npm run test:rig` 会加载六份 GLB，检验九组搭配的姿态与足部接触，再用固定正交机位导出 `frames-proof/phases.jpg`。上下两行分别采样快跑和冲刺，列与列之间相隔四分之一个步态周期。

`npm run build` 执行全量类型检查、单元测试、步态长测，构建托管目录和离线 HTML，并逐字节比对 GLB。仅构建单文件可运行 `npm run offline`。`python3 build.py` 保留为调用 npm 的兼容入口。需要联网下载依赖时请先在开发机安装，玩家打开成品无需安装 Node 或 Python。不要用文件协议直接双击托管版入口，请将整个 `dist/` 作为静态网站目录。

设置里可以选择自动、WebGPU 或 WebGL 2，点击重新加载后生效。切换会结束当前录像与轨迹，重要片段请先保存。也可以给游戏地址添加 `?renderer=webgpu` 或 `?renderer=webgl2`。自动模式优先使用可用的硬件 WebGPU，未提供合适适配器时启用 WebGL 2。局域网普通 HTTP 可能无法启用 WebGPU，可在 HTTPS 或 localhost 下测试。渲染器和画质可在「行记 → 设置」中确认。

测试可用 `CHROME`、`FIREFOX`、`WEBKIT` 指定已安装的浏览器路径。Linux 的 `USE_GL=1` 会要求测试使用 X11 上的 OpenGL。默认测试优先使用软件渲染。软硬件结果分别记录。需要记录设备性能时，在地址中加 `?metrics=1`，实际骑行后从设置保存 JSON。记录仅在本机生成，包含帧间隔、触控、横竖屏变化、浏览器和渲染信息。本轮验收范围为桌面端。

| 模块 | 职责 |
| --- | --- |
| stage、runtime、controls、dom | 场景生命周期、固定步长、动态分辨率及输入 |
| gpu/renderer、geometry、post、WGSL | 原生 WebGPU 场景、蒙皮、阴影、反射与后处理 |
| actor-assets、actor-rig、cloth-contact | GLB 导入与资产复用、动画混合、衣料碰撞 |
| route、navigation、land、habitat、water | 路线、地形、转向、障碍、植被和水面 |
| sprint、sprint-hud、shutter、trail-dust | 羽毛与催马时机、速度表、两种后端共用的快门参数、后蹄扬尘 |
| ridgeline、ridge-vista、slate、cloud-sea、waystone | 山脊高程、雪峰、岩层、云海、路标和风铃 |
| mount、anatomy、quarters、stride、gallop、horse-head | 人马总装、连续蒙皮、足部锁定、三拍与四拍步态、头颈 |
| strands、locks、tail、mane | 多段毛束、弯曲和长度约束、相邻束牵连及碰撞 |
| cast、behavior、rider、rider-face、regalia、tack | 角色与装备、表情、手臂和缰绳 |
| sky、climate、weather、sightline、range-shadow、bloom、ssao、exposure、mist | 昼夜、天气、遮挡、近远投影和后处理 |
| life、herds、camp、sound、samples | 动物、营地、环境声与配乐 |
| ride、lenses、director、panorama、ridge-tour | 游戏循环、镜头和三段实机演出 |
| journal、atlas、studio、postcards | 行记、地图、摄影和本地相册 |
| model.ts、recording、reel、movie | 轨迹类型、采样、回放与 WebM 封装 |

[模型制作与 GLB 导出](docs/models.md) 涵盖六份可编辑资产、动作列表和运行时差异。[四拍冲刺验收记录](docs/gallop.md) 说明当前实测范围。引擎许可见 [Three.js MIT](vendor/LICENSE-three.txt)，CC0 音效来源在 [samples.ts 文件开头](src/samples.ts)。

### 复现花海冲刺

第一条命令通过键盘控制马匹，并通过游戏内回放导出带声音的 WebM 和可重新导入的轨迹。第二条命令用 FFmpeg 转码为 MP4，用 FFprobe 和完整解码检查帧数、画面与双声道。只检查机位时可给第一条命令加 `--preview`。

```sh
node tools/capture-sprint.cjs frames-sprint
node tools/check-sprint-film.cjs frames-sprint --encode
```

下面的命令用两个独立的游戏实例录制并肩对照。画面按相同模拟时刻排列，前七秒正常播放，后五秒以半速展示收缰和离鞍。蹄印显示触地状态，音轨采用右侧骑行的蹄声和风声。建议安装 Noto Sans CJK SC 与 Noto Serif CJK SC。第一条命令加 `--preview` 可先查看关键帧。

```sh
node tools/compare-gallop.cjs frames-gallop
node tools/compare-gallop.cjs frames-gallop --encode
python3 tools/package-release.py release --gallop --film frames-sprint --comparison frames-gallop
```

只打包游戏、源码和已验证的截图与轨迹可用 `python3 tools/package-release.py release --gallop`。自定义构建会跳过与播放器不匹配的历史截图、轨迹。提供视频目录时，脚本会核对播放器和视频的文件哈希。

### 复现山脊跟拍

脚本从离线游戏的「山脊跟拍」入口出发，保持一条连续的骑行轨迹。每秒 60 步模拟，按每秒 24 帧输出 1920 × 1080 画面。`track.json` 可在游戏的「行记 → 回放」中导入。需要浏览器、FFmpeg 和 FFprobe。用新的空目录存放每次录制。

```sh
node tools/ridge-film.cjs frames-ridge
node tools/tour-audio.cjs frames-ridge
ffmpeg -framerate 24 -i frames-ridge/%d.jpg -f s16le -ar 48000 -ac 2 -i frames-ridge/mix.pcm \
  -vf 'scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709' \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -profile:v high -level:v 4.1 -refs 4 -preset slow -crf 17 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -threads 8 \
  -c:a aac -b:a 192k -movflags +faststart -metadata title='风过雪岭 · 云海山脊' frames-ridge/finished.mp4
node tools/check-ridge-film.cjs frames-ridge
```

快速检查构图可用 `node tools/ridge-film.cjs frames-proof --proof`，只渲染每秒首帧和最后一帧。需要逐个检查卡点时用 `npm run probe:stone`，全程统计用 `npm run survey:stones`。

在完整构建和影片检查后，运行 `python3 tools/package-release.py release --film frames-ridge` 可将游戏、源码、影片、轨迹、越障资料和校验清单放入 `release/`。不随包附送视频时可省略 `--film frames-ridge`。

### 复现实机巡游影片

以下流程按固定时间步逐帧读取游戏画面，输出约 450 MB 的 JPEG 中间文件。脚本选用三组人马展示不同造型。封面内的互动巡游保留玩家当前选择。

```sh
node tools/tour.cjs frames
node tools/tour-audio.cjs frames
node tools/check-tour.cjs frames
ffmpeg -framerate 24 -i frames/%d.jpg -f s16le -ar 48000 -ac 2 -i frames/mix.pcm -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k snowline-2.mp4
```

只看十二张构图预览可运行 `node tools/tour.cjs frames --proof`。原序章、角色与毛发镜头仍可用 `tools/capture.cjs`、`--cast` 和 `--hair` 录制。

人马近景使用六个连续镜头，共 24 秒。以下命令会另存一组画面和对应的环境声、蹄声和音乐。

```sh
node tools/capture.cjs closeups --hair
node tools/tour-audio.cjs closeups --reel
ffmpeg -framerate 24 -i closeups/%d.jpg -f s16le -ar 48000 -ac 2 -i closeups/mix.pcm -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k snowline-hair.mp4
```

运行 `node tools/verify-evidence.mjs` 可核对当前离线文件和托管构建、运动模糊对照、回放及实机录像的验收记录。它只检查记录的一致性。[八章版](docs/acceptance.md)、[山脊版](docs/ridge.md) 和[首版冲刺](docs/sprint.md) 的实测结果各自绑定原始版本，当前记录放在 `docs/gallop/`。

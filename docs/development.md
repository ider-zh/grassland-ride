# 风过雪岭 · 构建、托管与实机录制

[返回项目首页](../README.md) · [在线试玩](https://grassland-ride.9992099.xyz/) · [本次更新与验收](summit.md)

## 开发和校验

使用 Node.js 22 和 npm。游戏逻辑全部位于 `src/**/*.ts`，按 strict 模式编译。渲染器另有 GLSL 和 WGSL 着色器。浏览器测试、资源制作和发布工具放在 `tests`、`tools`，可使用 JavaScript。两种发布包都由 Vite 和锁定的 Three.js 0.180.0 构建。

```sh
npm ci
npm run dev
npm run build
npx playwright-core install chromium firefox webkit
npm run test:browser
npm run test:guidance
npm run test:rig
npm run test:effects
npm run test:shutter
npm run test:gpu
npm run test:engines
node --import tsx tools/ride-times.js
npm run test:circuit
node tests/summit-profile.browser.cjs
npm run verify:evidence
```

`npm run test:summit` 检查穿营、涉水、手动登顶、跨圈存档与旧版轨迹，`npm run test:circuit` 检查连续三圈的骑行状态与资源变化。`node tests/summit-profile.browser.cjs` 会用临时 Chromium 配置三次启动浏览器，分别保存跨圈进度、打开七个试骑入口和恢复原存档。运行 `npm run test:passage` 单独检查近景、启程、越石、回放和归路，`npm run test:guidance` 使用地形与碰撞数据批量试骑。单独测试冲刺可运行 `npm run test:sprint`。设置 `RENDERER=webgpu` 可选用 WebGPU，`PASSAGE_PROOFS` 和 `SPRINT_PROOFS` 分别指定截图目录。`RIDE_URL` 可指向已托管的玩家页面。运行 `node tools/check-host.mjs http://HOST:PORT/` 可核对托管资源。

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
| valley、circuit、highlands、relief | 谷地、环线路段、双角峰高度场和远近地形 |
| uplands、boreal、meltwater、stream、flock、beacons | 山林、浅滩、溪流、雁群和远处营火 |
| guidance、trail-router、leap | 离路探测、局部绕行、归路规划、起跳与落地 |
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

[模型制作与 GLB 导出](models.md) 涵盖六份可编辑资产、动作列表和运行时差异。[双角峰环线](summit.md) 说明当前实测范围。[自主归路](passage.md) 和 [四拍冲刺](gallop.md) 保留此前版本的记录。引擎许可见 [Three.js MIT](../vendor/LICENSE-three.txt)，CC0 音效来源在 [samples.ts 文件开头](../src/samples.ts)。

## 部署到 Cloudflare Pages

在 [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/git-integration/) 导入 GitHub 仓库 `ider-zh/grassland-ride`，按下表填写[构建设置](https://developers.cloudflare.com/pages/configuration/build-configuration/)。

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Framework preset | `None` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | 留空，使用仓库根目录 |

仓库的 [`.node-version`](../.node-version) 指定构建用的 [Node.js 版本](https://developers.cloudflare.com/pages/configuration/build-image/)。无需额外环境变量。只发布 `dist/`，其中包含首页和分开的六个模型。仓库根目录的 `风过雪岭.html` 是离线版，超过 Pages 的[单文件大小限制](https://developers.cloudflare.com/pages/platform/limits/)。

部署后，打开首页和 `/?scene=sprint&view=side`，按 **Shift** 试骑。也可以在本地构建后运行 `node tools/check-host.mjs https://grassland-ride.9992099.xyz/`，核对线上资源和各个场景入口。

## 实机录制

### 复现双角峰试骑与一分钟实机短片

先构建离线版并准备好 Chromium、FFmpeg 和 FFprobe。第一条命令以普通随行镜头从 5.75 km 连续骑到 6.85 km。第二条逐帧采集十个镜头，设置 `BOARDS=1` 可先在独立子目录检查构图。第三条从游戏的落蹄、声源位置和时间生成双声道声音，再编码并完整解码检查。设置 `CLIP=range` 或 `CLIP=fire` 可以单独导出连续下山或穿营片段。最后一条打包离线版、托管目录、源码、影片与跨圈轨迹。只需要游戏时可省略 `--film frames-summit`。

```sh
node --import tsx tools/survey-mirror.js frames-mirror
node tools/capture-summit.cjs frames-summit
node tools/encode-summit.cjs frames-summit
python3 tools/package-release.py release --summit --film frames-summit
```

### 对照下山时的远山

可以把[下山轨迹](summit/downhill.json)分别导入本版和上一个「自主归路」离线版，选择「骑行视角」播放。两份游戏分别绘制山脊与湖岸，马匹和镜头沿同一条轨迹前进。[实机同帧](summit/comparison.jpg)

生成上一节的素材后，按以下步骤输出左右同步的 13.5 秒对照，并随发布包保存。给第二条命令加 `--preview` 可以先看六组画面。已有全程素材时可用 `--encode-only` 复核轨迹和重新编码。

```sh
CLIP=range node tools/encode-summit.cjs frames-summit
node tools/compare-downhill.cjs 旧版.html frames-summit
python3 tools/package-release.py release --summit --film frames-summit --comparison frames-summit/comparison
```

### 复现启程、近景和四段野外试骑

需要 Chromium、FFmpeg 和 FFprobe。用空目录开始采集，若中断，重复第一条命令可跳过已经完成且版本一致的镜头。第三条命令打包离线 HTML、托管文件、源码、影片和湖岸回放轨迹。单独打包游戏可省略 `--film frames-passage`。

```sh
node tools/capture-passage.cjs frames-passage
node tools/encode-passage.cjs frames-passage
python3 tools/package-release.py release --passage --film frames-passage
```

如需附带越石与手动绕行的并排对照，按[同一块石头的两次试骑](passage.md#同一块石头直行和手动绕行)生成录像，再给打包命令加上 `--comparison frames-stone`。打包时会校验对照视频和两份游戏内导出的 WebM。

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

运行 `node tools/verify-evidence.mjs` 可核对当前离线文件和托管构建、运动模糊对照、回放及实机录像的验收记录。它只检查记录的一致性。[双角峰环线](summit.md) 区分当前构建和地名调整前的预览版本。预览记录放在 `docs/summit/preview/`，当前 WebGPU 三圈记录保留未完成状态。[八章版](acceptance.md)、[山脊版](ridge.md)、[首版冲刺](sprint.md)、[四拍冲刺](gallop.md) 和 [自主归路](passage.md) 的实测结果各自绑定原始版本。

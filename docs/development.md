# 风过雪岭 · 构建、托管与实机录制

[返回项目首页](../README.md) · [在线试玩](https://grassland-ride.9992099.xyz/) · [2.1 空间音效验收](spatial-audio.md)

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
npm run test:audio
npm run test:shutter
npm run test:gpu
npm run test:engines
node --import tsx tools/ride-times.js
npm run test:circuit
npm run test:fresh
npm run test:outings
OUTING=touch npm run test:outings
npm run verify:evidence
```

`npm run test:outings` 默认在断网单文件中验证五处奇遇、照片题注、夜间时段、动态天气和四季取色。用 `OUTING=birds`、`ridge`、`camp`、`horses` 或 `seasons` 单独选择一组。另用 `OUTING=touch` 检查 390 × 844 与 844 × 390 两种触屏布局。可指定 `CHROME`、`PROOFS` 和 `RIDE_URL`。在本机托管 `dist/` 后，运行 `RENDERER=webgpu RIDE_URL=http://127.0.0.1:4173/ npm run test:outings` 可校验 WebGPU。默认浏览器参数请求软件渲染，测试会核对实际后端。

开发服务器用 `/shell.html?scene=birds`，成品网页用 `/?scene=birds`。完整的五个参数见[沿途奇遇](riding-guide.md#沿途奇遇)。

`npm run test:fresh` 使用临时 Chromium 配置验证新启程、旧数据隔离、暂停、短按接管、偏好和刷新。默认使用断网单文件。指定 `RIDE_URL=http://127.0.0.1:4173/` 测本地 Web，配合 `RENDERER=webgpu` 核实后端。设置 `PROOFS` 指定截图目录，`LIVE=1` 观察 30 秒实时骑行，`FORD=1` 按 60 Hz 从牧场慢步到浅滩，不切场景。另有 `npm run test:passage` 检查近景、启程与越石，`npm run test:summit` 检查穿营、登顶、涉水、跨圈和摄影。

`GAIT_PROOF=frames-proof npm run test:rig` 会加载六份 GLB，检验九组搭配的姿态与足部接触，再用固定正交机位导出 `frames-proof/phases.jpg`。上下两行分别采样快跑和冲刺，列与列之间相隔四分之一个步态周期。

`npm run build` 执行全量类型检查、单元测试、步态长测，构建托管目录和离线 HTML，并逐字节比对 GLB。仅构建单文件可运行 `npm run offline`。`python3 build.py` 保留为调用 npm 的兼容入口。需要联网下载依赖时请先在开发机安装，玩家打开成品无需安装 Node 或 Python。不要用文件协议直接双击托管版入口，请将整个 `dist/` 作为静态网站目录。

设置里可以选择自动、WebGPU 或 WebGL 2，点击重新加载后生效。切换会结束本次骑行。也可以给游戏地址添加 `?renderer=webgpu` 或 `?renderer=webgl2`。自动模式优先使用可用的硬件 WebGPU，未提供合适适配器时启用 WebGL 2。局域网普通 HTTP 可能无法启用 WebGPU，可在 HTTPS 或 localhost 下测试。渲染器和画质可在「行记 → 设置」中确认。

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
| life、flock、herds、shepherd、camp | 野生动物、放牧与营地互动、鸟群起降 |
| nature、seasons | 水鸟入镜与遮挡判定、四季插值与植被颜色 |
| sound、audio/、samples | 镜头听者、距离衰减、地形遮挡、环境声、配乐与落蹄时序 |
| ride、lenses、director、panorama、ridge-tour | 游戏循环、镜头和三段实机演出 |
| journal、atlas、studio、postcards | 行记、地图、摄影和本地相册 |
| model.ts | 骑行姿态、摄影参数与偏好类型 |

[模型制作与 GLB 导出](models.md) 涵盖六份可编辑资产、动作列表和运行时差异。[空间音效](spatial-audio.md) 说明 2.1 的实测范围。[双角峰环线](summit.md) 记录 2.0 的实测结果。[自主归路](passage.md) 和 [四拍冲刺](gallop.md) 保留此前版本的记录。引擎许可见 [Three.js MIT](../vendor/LICENSE-three.txt)，CC0 音效来源在 [samples.ts 文件开头](../src/samples.ts)。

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

### 复现启程、近景和四段野外试骑

需要 Chromium、FFmpeg 和 FFprobe。用空目录开始采集，若中断，重复第一条命令可跳过已经完成且版本一致的镜头。第三条命令打包离线 HTML、托管文件、源码、影片。单独打包游戏可省略 `--film frames-passage`。

```sh
node tools/capture-passage.cjs frames-passage
node tools/encode-passage.cjs frames-passage
python3 tools/package-release.py release --passage --film frames-passage
```

### 复现实机巡游影片

以下流程按固定时间步逐帧读取游戏画面，输出约 450 MB 的 JPEG 中间文件。脚本选用三组人马展示不同造型。在封面按 Tab 选择的互动巡游保留玩家当前选择。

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

`npm run verify:evidence` 复核历史验收记录。当前候选版请运行构建、浏览器和声音测试，见本页开头。

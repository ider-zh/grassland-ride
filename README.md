<div align="center">

# 风过雪岭 · Snowline Meadows

**一款可以离线玩的 3D 骑马游戏。从云海山脊望见的雪峰，沿路就能骑上去。**

[**在线试玩**](https://grassland-ride.9992099.xyz/)　·　[下载离线版](https://github.com/ider-zh/grassland-ride/raw/refs/heads/main/%E9%A3%8E%E8%BF%87%E9%9B%AA%E5%B2%AD.html)　·　[骑行手册](docs/riding-guide.md)　·　[English](README.en.md)

[![骑手沿着云海山脊奔下山坡，镜湖和双角峰在暮色中显现。点击从山脊出发。](docs/summit/ridge.jpg)](https://grassland-ride.9992099.xyz/?scene=descent)

**13 个章节**　·　**9.6 km 环线**　·　**3 匹坐骑 × 3 位骑手**　·　**9 种机位**

</div>

点 **启程骑行**，每次都从风起牧场出发。按 **Tab** 打开行记，可选站、看巡游或调整偏好。刷新页面或回到封面会结束本次骑行。

马沿着小径自己走。你可以随时接过缰绳，绕到湖边涉水，或赶在天亮前登上双角峰。想恢复自动循路就按 R，穿过营地，跟着雁群回到雪岭之门，继续下一圈。

《风过雪岭》用 [Three.js](https://threejs.org/) 和 TypeScript 开发，支持 WebGPU 与 WebGL 2。直接在桌面浏览器里玩，或下载单个 HTML 文件，断网后也能骑行和拍照。

## 2.2 · 沿途奇遇

在 **Tab → 旅程 → 沿途奇遇** 选一个起点，或沿途遇见它们。每个地点都可以直接骑过。

- **浅滩寻鸟**　白天在岸边停一会儿，等水鸟低头觅食。按 **P** 选择「对焦水鸟」，拍下喙尖的涟漪。也可以按 **Shift** 惊起鸟群再拍。
- **山脊穿旗与风铃寻景**　走主脊时按 **E** 开始穿旗，用 **A / D** 换道。想看双峰，就在岔口按 **Q** 选风铃小径，看到青绸后按 **E** 去望峰台。
- **营火寻羊与野马同行**　在营地按 **E** 添柴，按 **L** 唤犬，沿路慢步送小羊归栏。在云影长坡按 **F** 挥手，以奔跑步态保持四秒，等两匹野马靠近。

在 **Tab → 设置** 可选择「动态云雨」和「四季流转」，也可固定季节和天气。详见[奇遇与季节](docs/riding-guide.md#沿途奇遇)。

## 从云海山脊骑到双角峰

点击下面的图片就能从对应位置开始试骑。

<table>
<tr>
<td width="50%"><a href="https://grassland-ride.9992099.xyz/?scene=bay"><img src="docs/summit/6440.jpg" alt="镜湖浅湾，右侧水面映出对岸的主峰"></a><br><b>6.44 km · 镜湖浅湾</b><br>保持随行视角，看右侧湖面的雪峰倒影。</td>
<td width="50%"><a href="https://grassland-ride.9992099.xyz/?scene=lookout"><img src="docs/summit/overlook.jpg" alt="站在双角峰西侧雪台的铜铃旁，回望镜湖和云海山脊"></a><br><b>13.00 km · 峰顶雪台</b><br>马在铜铃旁驻足。按 M 听风，按 W 再出发。</td>
</tr>
</table>

| 想试什么 | 从这里出发 |
| --- | --- |
| 从山脊追踪远山，沿湖岸看倒影 | [云海山脊](https://grassland-ride.9992099.xyz/?scene=descent) · [浅湾](https://grassland-ride.9992099.xyz/?scene=bay) |
| 骑过旧终点，看看营火之后的路 | [星夜营地](https://grassland-ride.9992099.xyz/?scene=camp) · [星松林](https://grassland-ride.9992099.xyz/?scene=pines) |
| 从支路涉水，或跟着主路过桥 | [浅滩岔口](https://grassland-ride.9992099.xyz/?scene=ford) · [冰川溪谷](https://grassland-ride.9992099.xyz/?scene=glacier) · [石桥](https://grassland-ride.9992099.xyz/?scene=bridge) |
| 自己骑上主峰，或直接在峰顶看风景 | [盘山道](https://grassland-ride.9992099.xyz/?scene=ascent) · [峰顶岔口](https://grassland-ride.9992099.xyz/?scene=summit) · [西侧雪台](https://grassland-ride.9992099.xyz/?scene=lookout) |
| 看雁群下山，保持步态进入下一圈 | [归雁草甸](https://grassland-ride.9992099.xyz/?scene=meadow) · [合流点](https://grassland-ride.9992099.xyz/?scene=merge) |

**第一次登顶**　看到「峰顶岔口」时按 S 减到小跑。靠近铜铃时按 D 右转，向西约 18 米就能到雪台。按 R 回到主路。双角峰的主峰可以抵达，尖峭的副峰和外围山岭是远景。

## 骑行与摄影

| 操作 | 按键 |
| --- | --- |
| 逐档加速、减速至驻足 | W / S |
| 离路探索、转向，回到主路 | A / D，R |
| 冲刺和续冲 | 点按 Shift |
| 换马、换骑手，查看鬃毛和马尾 | B 进入行装，1 / 2 更换，J 切换特写 |
| 环视、拉近、切换机位 | 鼠标拖动、滚轮、V |
| 打开声音，进入摄影、行记 | M，P，Tab |

- **自由骑行**　马可以迈过、跳过或绕开矮石。离路后松开方向键，马会在开阔地继续走，接近崖缘或深水时寻找安全的归路。[试试湖岸归路](https://grassland-ride.9992099.xyz/?scene=shore)
- **步态与毛发**　从快跑进入冲刺时，马匹伸颈，骑手离鞍前倾。鬃毛与马尾由多段毛束带动，随步态、转弯和风向摆动。[从侧面看冲刺](https://grassland-ride.9992099.xyz/?scene=sprint&view=side)
- **营地与日夜**　沿主路穿营会继续骑行。想休息就靠左停在篝火旁，按 E 添柴、L 唤犬、N 歇到天明。
- **空间音效**　按 M 开启，滚轮拉远听蹄声退到风声后面。靠近第一处浅滩时，留意鸟群从哪一侧飞起。[试听 25 秒](docs/spatial/ride.mp3)
- **摄影**　按 P 定格画面，可下载 4K 照片，在行记的相册里查看。

[完整按键与章节表](docs/riding-guide.md) · [环线地图](docs/summit/loop.svg) · [人马资产与骨骼](docs/models.md) · [归路与越障](docs/passage.md) · [四拍冲刺](docs/gallop.md)

## 项目进度

**2.1 · 空间音效**　2026 年 12 月 14 日

- [x] 小鸟、鹰和雁的叫声跟随场景里的个体。附近没有鸟时，系统不再凭空播放鸟鸣。
- [x] 马蹄、呼吸、鞍具和迎面风声随镜头远近变化。把同一次落蹄从 3.1 米拉到 9 米，独立测试降低了 9.8 dB。
- [x] 25 秒快跑试听记录了 185 次落蹄和 1 次鸟群惊飞。默认慢步沿路约两分钟才接近浅滩。[试听与实测范围](docs/spatial-audio.md)

**2.0 · 双角峰环线**　2026 年 12 月 14 日

![同一条下坡轨迹的第 201 帧。左侧为原先下沉的山墙，右侧为固定在湖对岸的双角峰。](docs/summit/comparison.jpg)

- [x] 远山、地面与倒影共用山体数据。1,440 次固定机位轮廓读回中，中心最高点最多移动 1 像素。
- [x] 旧终点后新增约 6.44 km 道路。环线的 420 次离路试骑全部归路。
- [x] 2.0 的 Chromium、Firefox 和 WebKit 均跑过穿营、溪谷、峰顶和合流。
- [x] WebGL 2 连续三圈完成。两种后端各自导出 4K 照片。
- [ ] 2.0 构建的 WebGPU 三圈复测暂停于第 22 / 36 个检查点。其余八组专项回归与完整短片重录待续。

软件渲染下，七处机位的绘制、读回和 JPEG 编码耗时中位数较上一版增加 13.1%（WebGL 2）和 27.3%（WebGPU）。实际显卡帧率与显存尚未测量。移动端未纳入本轮验收。

[查看实测数据与限制](docs/summit.md) · [预览版十段实机画面](docs/summit/preview/trials.jpg) · [对比三个下山机位](docs/summit/descent.jpg)

## 本地开发

使用 Node.js 22 和 npm。在仓库根目录运行以下命令即可打开开发版。

```sh
git clone https://github.com/ider-zh/grassland-ride.git
cd grassland-ride
npm ci
npm run dev
```

运行 `npm run build` 生成托管目录 `dist/` 和独立的 `风过雪岭.html`。Cloudflare Pages 使用 `main` 分支，以 `npm run build` 构建，只发布 `dist/`。

[开发、部署与录制指南](docs/development.md) · [游戏源码](src/) · [模型资源](assets/) · [测试](tests/) · [工具](tools/)

## 常见问题

**为什么合流时路标从 14.80 km 变成 5.32 km？**

主路在雪岭之门接回旧路。路标表示你所在的位置，里程表会继续累计实际骑行距离。按 Tab 可以随时回到前五章。

**怎样中途歇一会？**

按空格暂停，再按一次继续。打开行记和摄影时，马也会等你。关掉页面后，照片与偏好仍保留在当前浏览器中。

**离线版怎么打开？**

用启用硬件加速的 Chrome 或 Edge 打开下载好的 `风过雪岭.html`。若运行不流畅，在「Tab → 设置」切到流畅画质或 WebGL 2。

## 反馈与授权

遇到卡点或画面跳变，可以[提交问题](https://github.com/ider-zh/grassland-ride/issues)，附上场景链接、浏览器、渲染后端和复现步骤或截图。

仓库尚未声明项目整体许可证。Three.js 使用 [MIT 许可证](vendor/LICENSE-three.txt)，音效的 CC0 来源见 [音频素材说明](src/samples.ts)。项目由 [@ider-zh](https://github.com/ider-zh) 维护。

<div align="center">

# Snowline Meadows · 风过雪岭

**A 3D horseback riding game for the browser. See a peak across the lake, then follow the trail all the way up.**

[**Play online**](https://grassland-ride.9992099.xyz/)　·　[Download the offline game](https://github.com/ider-zh/grassland-ride/raw/refs/heads/main/%E9%A3%8E%E8%BF%87%E9%9B%AA%E5%B2%AD.html)　·　[Trail map](docs/summit/loop.svg)　·　[简体中文](README.md)

[![A rider descending from the ridge toward Mirror Lake at sunset. Click to start on the ridge.](docs/summit/ridge.jpg)](https://grassland-ride.9992099.xyz/?scene=descent)

**13 chapters**　·　**9.6 km loop**　·　**3 horses × 3 riders**　·　**9 camera views**

</div>

Start in the pasture and let your horse follow the road. Take the reins to ford a stream, stop at the campfire or climb to the summit before sunrise. The trail curves back to the mountain pass, where the next lap begins without a loading screen.

Snowline Meadows runs on [Three.js](https://threejs.org/) and TypeScript with WebGPU and WebGL 2 rendering. The offline HTML file includes the game, models and sounds. Use a desktop browser with hardware acceleration enabled. **The in-game menus are in Chinese.** Select **启程骑行** to start or **续行** to resume.

## Ride from the ridge to the summit

Click either image to start at that location. Trial links leave your regular save intact.

<table>
<tr>
<td width="50%"><a href="https://grassland-ride.9992099.xyz/?scene=bay"><img src="docs/summit/6440.jpg" alt="The main peak reflected in the shallows of Mirror Lake"></a><br><b>6.44 km · Mirror Lake</b><br>Watch the reflection on your right as the trail bends.</td>
<td width="50%"><a href="https://grassland-ride.9992099.xyz/?scene=lookout"><img src="docs/summit/overlook.jpg" alt="Looking back across the lake from the summit beside a bronze bell"></a><br><b>13.00 km · Summit overlook</b><br>Press M to hear the bells. Press W when ready to leave.</td>
</tr>
</table>

| What to try | Start here |
| --- | --- |
| Follow the silhouette of the two peaks down to the lake | [Ridge](https://grassland-ride.9992099.xyz/?scene=descent) · [Shallows](https://grassland-ride.9992099.xyz/?scene=bay) |
| Ride through the old finish and into the forest | [Camp](https://grassland-ride.9992099.xyz/?scene=camp) · [Pines](https://grassland-ride.9992099.xyz/?scene=pines) |
| Cross the river on the trail or take the ford | [Ford](https://grassland-ride.9992099.xyz/?scene=ford) · [Glacial valley](https://grassland-ride.9992099.xyz/?scene=glacier) · [Bridge](https://grassland-ride.9992099.xyz/?scene=bridge) |
| Climb the switchbacks and stop at the summit | [Ascent](https://grassland-ride.9992099.xyz/?scene=ascent) · [Summit turn](https://grassland-ride.9992099.xyz/?scene=summit) · [Overlook](https://grassland-ride.9992099.xyz/?scene=lookout) |
| Follow the geese downhill and start another lap | [Meadow](https://grassland-ride.9992099.xyz/?scene=meadow) · [Merge](https://grassland-ride.9992099.xyz/?scene=merge) |

**To reach the overlook yourself**, slow to a trot at the summit turn. Near the bronze bell, steer right with D and ride about 18 metres west. Press R to rejoin the trail. The main summit is rideable. The steeper spire and outer mountain range form the backdrop.

## Controls

| Action | Keys |
| --- | --- |
| Change gait, slow to a stop | W / S |
| Steer, return to the trail | A / D, R |
| Sprint, chain another sprint | Tap Shift |
| Open the stable, switch horse or rider, inspect hair | B, 1 / 2, J |
| Look around, zoom, change camera | Drag, scroll, V |
| Toggle sound, take photos, open the travel journal | M, P, Tab |
| Add firewood, call the dog, rest until dawn | E, L, N near the campfire |

- **Free riding** lets your horse keep moving off the road and look for a safe return near cliffs or deep water. [Try a lakeside return](https://grassland-ride.9992099.xyz/?scene=shore).
- **Galloping** changes the horse's stride and the rider's posture. The mane and tail respond to movement, turns and wind. [Watch from the side](https://grassland-ride.9992099.xyz/?scene=sprint&view=side).
- **Photo mode and replays** support 4K photos, the last three minutes of your ride, WebM video and JSON tracks. [Download a descent track](docs/summit/downhill.json), then choose **Tab → 回放 → 读取轨迹 → 骑行视角**.

## Project status

**2.0 · Twin Peaks loop**　14 December 2026

![The same frame of a descent in the earlier build on the left and the current game on the right.](docs/summit/comparison.jpg)

- [x] The mountain, ground and reflection share the same terrain. Across 1,440 fixed-camera silhouette readbacks, the peak moved at most one pixel in the centre columns.
- [x] The new route adds 6.44 km beyond camp. All 420 off-road trials on the new loop returned to the road.
- [x] All 94 build tests passed. Chromium, Firefox and WebKit crossed the camp, valley, summit and merge. Both rendering backends restored the saved position after two browser restarts and seven trial links.
- [x] WebGL 2 completed three laps. Both backends exported a 4K photograph and a five-second video spanning the merge.
- [ ] The current WebGPU repeat stopped at checkpoint 22 of 36. Eight additional regression groups and the full video remain to be repeated on this build.

In software rendering, the median time for rendering, readback and JPEG encoding across seven locations increased by 13.1% with WebGL 2 and 27.3% with WebGPU. Hardware frame rates and VRAM use remain unmeasured. This round covered desktop browsers only.

[Results and limitations, in Chinese](docs/summit.md) · [Ten stills from the preview build](docs/summit/preview/trials.jpg) · [Three before-and-after views](docs/summit/descent.jpg)

## Run locally

Use Node.js 22 and npm.

```sh
git clone https://github.com/ider-zh/grassland-ride.git
cd grassland-ride
npm ci
npm run dev
```

Run `npm run build` to produce the static site in `dist/` and the offline file `风过雪岭.html`. For Cloudflare Pages, select `main`, build with `npm run build` and publish `dist/`.

[Source](src/) · [Assets](assets/) · [Tests](tests/) · [Tools](tools/) · [Development guide, in Chinese](docs/development.md)

## FAQ

**Why does the road marker change from 14.80 km to 5.32 km?**

The road merges into the mountain pass. The marker shows your location on the trail. The odometer keeps adding distance. You can revisit the first five chapters through Tab.

**Why is the horse still standing at camp after loading an older save?**

The game preserves a stopped horse's gait. Press W to ride on. If the horse is already moving, it follows the road past camp.

**How do I play offline?**

Open the downloaded HTML file in Chrome or Edge. If needed, use **Tab → 设置** to switch to WebGL 2 or lower the quality. Export important tracks before clearing browser data or changing devices.

## Feedback and credits

[Report an issue](https://github.com/ider-zh/grassland-ride/issues) with the scene link, browser, renderer and a replay track if possible.

No project-wide license has been declared. Three.js is distributed under the [MIT license](vendor/LICENSE-three.txt). [Audio credits](src/samples.ts) list the CC0 sources. Maintained by [@ider-zh](https://github.com/ider-zh).

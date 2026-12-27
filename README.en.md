<div align="center">

# Snowline Meadows · 风过雪岭

**A 3D horseback riding game for the browser. See a peak across the lake, then follow the trail all the way up.**

[**Play online**](https://grassland-ride.9992099.xyz/)　·　[Download the offline game](https://github.com/ider-zh/grassland-ride/raw/refs/heads/main/%E9%A3%8E%E8%BF%87%E9%9B%AA%E5%B2%AD.html)　·　[Trail map](docs/summit/loop.svg)　·　[简体中文](README.md)

[![A rider descending from the ridge toward Mirror Lake at sunset. Click to start on the ridge.](docs/summit/ridge.jpg)](https://grassland-ride.9992099.xyz/?scene=descent)

**13 chapters**　·　**9.6 km loop**　·　**3 horses × 3 riders**　·　**9 camera views**

</div>

Start in the pasture and let your horse follow the road. Take the reins to ford a stream, stop at the campfire or climb to the summit before sunrise. The trail curves back to the mountain pass, where the next lap begins without a loading screen.

Snowline Meadows runs on [Three.js](https://threejs.org/) and TypeScript with WebGPU and WebGL 2 rendering. The offline HTML file includes the game, models and sounds. Use a desktop browser with hardware acceleration enabled. **The in-game menus are in Chinese.** Select **启程骑行** for a fresh ride from the pasture. Press **Tab** to open the journal. Reloading or returning to the title ends the ride.

## 2.2 · Encounters on the trail

Open **Tab → 旅程 → 沿途奇遇** to jump to any of the five encounters. You can also find them on the trail and ride straight past.

- **浅滩寻鸟** — Stop by the water in daylight. Wait for the birds to feed, press **P** and choose **对焦水鸟** to photograph the ripples. Sprint to catch them taking flight.
- **山脊穿旗** and **风铃寻景** — Press **E** on the main ridge and tap **A / D** to weave through three flag gates. For a quieter route, choose **Q** at the fork, then **E** by the teal ribbons to reach the overlook.
- **营火寻羊** and **野马同行** — Stoke the fire with **E** and call the dog with **L**. Walk beside the lamb until it reaches the pen. On the long slope, wave with **F** and hold a canter for four seconds to ride alongside two wild horses.

In **Tab → 设置**, try **动态云雨** for changing weather and **四季流转** for the eight-minute seasonal cycle. Both can be set independently.

## Ride from the ridge to the summit

Click either image to start a trial ride at that location.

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

- **Free riding** lets your horse keep moving off the road and look for a safe return near cliffs or deep water. Press R to enable automatic steering again. [Try a lakeside return](https://grassland-ride.9992099.xyz/?scene=shore).
- **Galloping** changes the horse's stride and the rider's posture. The mane and tail respond to movement, turns and wind. [Watch from the side](https://grassland-ride.9992099.xyz/?scene=sprint&view=side).
- **Spatial audio** follows the camera. Press M, scroll out, then listen for the flock taking off at the first ford. [Listen to a 25-second excerpt](docs/spatial/ride.mp3).
- **Photo mode** freezes the scene. Press P to take a 4K photo and find it in the journal album.

## Project status

**2.1 · Spatial audio**　14 December 2026

- [x] Songbirds, eagles and geese call from their own positions. Empty stretches are free of randomly placed bird calls.
- [x] Hooves, breath, tack and the rush of air recede with the camera. An isolated hoof strike dropped 9.8 dB between 3.1 and 9 metres.
- [x] A 25-second fast-run demo captured 185 hoof contacts and one flock taking off. [Measurements and scope, in Chinese](docs/spatial-audio.md).

**2.0 · Twin Peaks loop**　14 December 2026

![The same frame of a descent in the earlier build on the left and the current game on the right.](docs/summit/comparison.jpg)

- [x] The mountain, ground and reflection share the same terrain. Across 1,440 fixed-camera silhouette readbacks, the peak moved at most one pixel in the centre columns.
- [x] The new route adds 6.44 km beyond camp. All 420 off-road trials on the new loop returned to the road.
- [x] Chromium, Firefox and WebKit crossed the camp, valley, summit and merge in 2.0.
- [x] WebGL 2 completed three laps. Both backends exported a 4K photograph.
- [ ] The 2.0 WebGPU repeat stopped at checkpoint 22 of 36. Eight additional regression groups and the full video remain to be repeated on the 2.0 build.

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

**How can I take a break?**

Press Space to pause or continue. Opening the journal or photo mode also pauses the ride.

**How do I play offline?**

Open the downloaded HTML file in Chrome or Edge. If needed, use **Tab → 设置** to switch to WebGL 2 or lower the quality.

## Feedback and credits

[Report an issue](https://github.com/ider-zh/grassland-ride/issues) with the scene link, browser, renderer and steps to reproduce the issue.

No project-wide license has been declared. Three.js is distributed under the [MIT license](vendor/LICENSE-three.txt). [Audio credits](src/samples.ts) list the CC0 sources. Maintained by [@ider-zh](https://github.com/ider-zh).

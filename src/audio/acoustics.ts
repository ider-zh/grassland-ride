import {chapters,chapterAt} from '../valley.js'
import {gate,mergeAt} from '../circuit.js'
import {smooth} from './attenuation.js'

// Indexed by route chapter (not world Z), so climbing back above the lake
// doesn't bring the lowland insects or the sound of the shore with it.
//              wind   leaves insects  water  echo
const profiles=[
  [ .89,  .65,  .86,  .86,  .45], // pasture
  [ .83,  .79, 1.00,  .82,  .33], // flowers
  [ .61,  .94,  .76, 1.18, 1.26], // birch valley
  [1.12,  .42,  .72,  .86,  .57], // hills
  [ .70, 1.00,  .59,  .88,  .77], // pine forest
  [ .94,  .12,  .09,  .61,  .91], // snowy pass
  [1.24,  .04,  .00,  .54, 1.52], // exposed ridge
  [ .84,  .32,  .52, 1.06,  .83], // lake
  [ .60,  .74,  .85,  .76,  .56], // camp
  [ .66,  .89,  .67,  .78,  .73], // starlit pines
  [ .75,  .23,  .13, 1.19, 1.68], // glacial stream
  [1.07,  .05,  .00,  .63, 1.31], // twin peaks
  [ .97,  .60,  .42,  .72,  .59]  // returning geese
] as const

export function soundProfile(mark:number){
  const i=chapterAt(mark),end=chapters[i+1]?.at??mergeAt
  const a=profiles[i],b=profiles[i+1]??profiles[chapterAt(gate)]
  const u=smooth(1-(end-mark)/70)
  const [wind,leaves,insects,water,echo]=a.map((v,k)=>v+(b[k]-v)*u)
  return {wind,leaves,insects,water,echo}
}

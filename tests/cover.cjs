// Use the player's actual route to secondary actions, including after reload.
const assert=require('node:assert/strict')

async function openCoverJournal(page){
  await page.waitForSelector('#rideNew')
  assert.deepEqual(await page.locator('button:visible').evaluateAll(nodes=>nodes.map(n=>n.id)),['rideNew'])
  await page.keyboard.press('Tab')
  await page.waitForSelector('#logbook [data-panel="map"]')
}

module.exports={openCoverJournal}

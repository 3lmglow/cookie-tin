// Test the actual single-file distribution with the network disconnected.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve, join, basename, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { scenes } from '../src/gift-types.ts'

async function launchBrowser() {
  if (process.env.PROOF_BROWSER) {
    return chromium.launch({ channel: process.env.PROOF_BROWSER, headless: true })
  }
  const candidates = [
    { channel: 'msedge' },
    { channel: 'chrome' },
    { channel: 'chromium' },
    {},
  ]
  let lastError
  for (const opts of candidates) {
    try {
      return await chromium.launch({ ...opts, headless: true })
    } catch (error) {
      lastError = error
    }
  }
  throw new Error('未找到可用的 Chromium/Chrome/Edge 浏览器，请安装浏览器或设置 PROOF_BROWSER：' + lastError?.message)
}

const { values: { scene, html }, positionals: files } = parseArgs({
  options: { scene: { type: 'string' }, html: { type: 'string' } }, allowPositionals: true,
})
if (html) assert.equal(files.length, 1, '--html requires the original JSON recipe')
if (scene !== undefined) {
  assert.ok(Object.hasOwn(scenes, scene), 'Unknown Christmas scene')
  if (!files.length) files.push('gifts/christmas.json')
}
const browser = await launchBrowser()
const errors = []
const desktop = { width: 1440, height: 990 }
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }

// A new WebGL context can round a handful of wax highlights by one RGB
// level. Do not relax the byte-for-byte comparisons within a single page.
async function sameAfterReload(page, before, after, description) {
  if (before.equals(after)) return
  const changed = await page.evaluate(async frames => {
    const [a, b] = await Promise.all(frames.map(async data => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const { width, height } = image
      const ctx = new OffscreenCanvas(width, height).getContext('2d')
      ctx.drawImage(image, 0, 0)
      return ctx.getImageData(0, 0, width, height).data
    }))
    if (a.length !== b.length) return Infinity
    let count = 0
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) > 1) return Infinity
      if (a[i] !== b[i]) count++
    }
    return count
  }, [before.toString('base64'), after.toString('base64')])
  assert.ok(changed <= 32, description + ' (changed channels: ' + changed + ')')
}

async function proof(file, mobile) {
  const source = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  const name = join('Gifts', 'tin-' + basename(file, '.json') + (scene ? '-' + scene : ''))
  const setting = scene ?? source.scene ?? (source.paper === 'christmas' ? 'morning' : undefined)
  const style = source.card.style ?? scenes[setting]?.style ?? 'seal'
  const label = name + (mobile ? ' phone' : ' desktop')
  const output = html ? resolve('proofs', 'standalone', basename(dirname(resolve(html))), name) : resolve('proofs', name)
  await mkdir(output, { recursive: true })
  const url = pathToFileURL(html ? resolve(html) : resolve('dist', name, 'Cookie-Tin.html')).href
  const page = await browser.newPage({
    viewport: mobile ? portrait : desktop, offline: true,
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, reducedMotion: 'no-preference',
  })
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  page.on('pageerror', e => { errors.push(e.message); console.error(e) })
  page.on('console', entry => { if (entry.type() === 'error') { errors.push(entry.text()); console.error(entry.text()) } })
  const capture = view => page.screenshot({ path: join(output, view + '.png') })
  const ready = async () => page.evaluate(() => new Promise(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  console.time(label)
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('canvas[data-lid=closed]', { timeout: 30000 })
  console.timeLog(label, '· closed')
  assert.equal(await page.locator('canvas[data-view]').count(), 0)
  assert.ok(await page.locator('canvas').evaluate(el => el.inert))
  await page.locator('#unwrap span').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
  await capture(mobile ? 'phone-closed' : 'closed')
  if (mobile) await page.touchscreen.tap(195, 370)
  else await page.mouse.click(720, 440)
  await page.waitForSelector('canvas[data-lid=lifting]', { timeout: 30000 })
  await page.waitForSelector('canvas[data-view=default]', { timeout: 30000 })
  assert.equal(await page.locator('#unwrap').count(), 0)
  assert.ok(!await page.locator('canvas').evaluate(el => el.inert))
  assert.ok(await page.locator('#hint').isVisible(), 'Opening hint should be visible after unboxing')
  console.timeEnd(label)
  const title = mobile ? 'phone' : 'default'
  const initial = await capture(title)
  const parcel = JSON.parse(await page.locator('script#parcel').textContent())
  assert.equal(parcel.pack.scene, setting)
  assert.equal(await page.locator('body').getAttribute('data-scene'), setting ?? null)
  assert.equal(parcel.pack.finish, source.finish ?? scenes[setting]?.finish ?? 'jade')
  assert.equal(parcel.pack.card.style, style)
  for (const key of ['to', 'from', 'text']) {
    assert.equal(parcel.pack.card[key], source.card[key].replace(/\r\n?/g, '\n'))
  }
  const license = await page.locator('template#cookie-tin-license').evaluate(n => n.content.textContent)
  assert.equal(license.trim(), (await readFile('LICENSE', 'utf8')).replaceAll('\r\n', '\n').trim())
  const notices = await page.locator('template#third-party-notices').evaluate(n => n.content.textContent)
  for (const pkg of ['three', 'svgpath', 'delaunator', 'simplex-noise', 'robust-predicates'])
    assert.ok(notices.includes('## ' + pkg + ' - '), 'Missing notice for ' + pkg)
  const chinese = source.card.font === 'print' ? '@fontsource-variable/noto-serif-sc' : '@fontsource/lxgw-wenkai'
  for (const font of ['@fontsource/caveat', chinese]) {
    const terms = await readFile(join('node_modules', font, 'LICENSE'), 'utf8')
    assert.ok(notices.includes(terms.replaceAll('\r\n', '\n').trim()), 'Missing font license: ' + font)
  }
  assert.ok(await page.evaluate(() => [...document.fonts].length >= 2 &&
    [...document.fonts].every(face => face.status === 'loaded')))
  const dialog = page.locator('dialog.tin-letter')
  async function checkFlap() {
    // Freeze both sides of the hinge. Removing the entire printed face
    // (including wax) must only change the closed side of the envelope.
    const face = dialog.locator('.letter-flap-face')
    async function stopAt(progress) {
      await dialog.evaluate((d, t) => {
        const animations = d.getAnimations({ subtree: true })
        const hinge = animations.find(a => a.animationName === 'letter-flap')
        const { delay, duration } = hinge.effect.getTiming()
        for (const a of animations) {
          a.pause()
          a.currentTime = delay + duration * t
        }
      }, progress)
    }
    const prefix = mobile ? 'phone-envelope-' : 'envelope-'
    for (const [t, side] of [[.15, 'front'], [.8, 'back']]) {
      await stopAt(t)
      await ready()
      const shown = await capture(prefix + side)
      await face.evaluate(el => el.style.visibility = 'hidden')
      await ready()
      const hidden = await page.screenshot()
      await face.evaluate(el => el.style.removeProperty('visibility'))
      assert.equal(shown.equals(hidden), side === 'back', 'Wrong print visibility: ' + side)
    }
    await stopAt(1.22)
    await capture(prefix + 'pull')
    await dialog.evaluate(d => d.getAnimations({ subtree: true }).forEach(a => a.play()))
  }
  async function presented() {
    await dialog.waitFor({ state: 'visible', timeout: 3000 })
    await dialog.evaluate(async d => Promise.all(d.getAnimations({ subtree: true }).map(a => a.finished)))
    assert.equal(await dialog.isVisible(), true)
  }
  async function open(x, y) {
    if (mobile) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    if (style === 'seal') await checkFlap()
    await presented()
  }
  if (mobile) await open(198, 636)
  else await open(305, 456)
  assert.equal(await dialog.getAttribute('data-style'), style)
  for (const field of ['to', 'text', 'from']) {
    const actual = await dialog.locator('.letter-' + (field === 'text' ? 'body' : field)).textContent()
    assert.equal(actual, source.card[field].replace(/\r\n?/g, '\n'))
  }
  const check = async () => {
    assert.ok(await page.locator('.letter-close').evaluate(button => {
      const r = button.getBoundingClientRect()
      return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
    }), 'Close button out of reach')
    assert.ok(await page.locator('.letter-page').evaluate(p => p.scrollWidth === p.clientWidth))
  }
  await check()
  await capture(mobile ? 'phone-letter' : 'card')
  if (mobile) {
    await page.setViewportSize(landscape)
    await ready()
    await check()
    const pageText = page.locator('.letter-page')
    await pageText.evaluate(el => { el.scrollTop = el.scrollHeight })
    assert.ok(await pageText.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1))
    await capture('phone-letter-end')
    await page.locator('.letter-close').tap()
    await dialog.waitFor({ state: 'hidden' })
    await capture('phone-landscape')
    await page.setViewportSize(portrait)
    await ready()
  } else {
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await page.locator('canvas').focus()
    await page.keyboard.press('Enter')
    await presented()
    await page.mouse.click(40, 40)
    await dialog.waitFor({ state: 'hidden' })
    await page.locator('canvas').blur()
  }
  await ready()
  assert.ok(initial.equals(await page.screenshot()), 'Closing the letter changed the composition')

  // The centre may land on a seam. Sample nearby positions, not a DOM
  // shortcut; this exercises the same ray, tap threshold and gestures as a gift.
  const tasting = page.locator('#tasting')
  const waitFace = face => page.waitForSelector('#tasting[data-face=' + face + ']', { timeout: 6000 })
  const plate = mobile ? [195,316] : [960,480]
  for (const [dx,dy] of [[0,0],[27,-13],[-26,26]]) {
    const [x,y] = [plate[0]+dx,plate[1]+dy]
    if (mobile) await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    if (await tasting.waitFor({ state:'visible', timeout:1800 }).then(() => true, () => false)) break
  }
  await waitFace('front')
  assert.ok(!await dialog.isVisible())
  const index = Number(await tasting.getAttribute('data-piece')) - 1
  const note = tasting.locator('output')
  assert.equal(await note.textContent(), '')
  const picked = await capture(title+'-lift')
  const flip = tasting.locator('#flip')
  if (mobile) await flip.tap()
  else {
    await page.mouse.move(620,445)
    await page.mouse.down()
    await page.mouse.move(1110,425,{ steps:5 })
    await page.mouse.up()
  }
  await waitFace('back')
  assert.equal(await note.textContent(), source.cookies[index]?.secret?.replace(/\\r\\n?/g,'\\n') ?? '')
  assert.ok(!picked.equals(await capture(title+'-back')))
  if (mobile) await tasting.locator('#replace').tap()
  else await page.keyboard.press('Escape')
  await tasting.waitFor({ state: 'hidden' })
  await ready()
  assert.ok(initial.equals(await page.screenshot()), 'Putting the biscuit back changed the composition')

  // On a second pick re-use the same oven, including the no-animation path.
  const surprise = source.cookies.findIndex(c => c.secret)
  if (surprise !== -1) {
    await page.emulateMedia({ reducedMotion:'reduce' })
    await page.locator('canvas').focus()
    const key = surprise < index ? 'ArrowLeft' : 'ArrowRight'
    const turns = surprise === index ? ['ArrowRight','ArrowLeft'] :
      Array(Math.abs(surprise-index)).fill(key)
    for (const [i,arrow] of turns.entries()) {
      await page.keyboard.press(arrow)
      await waitFace('front')
      if (i === turns.length-1) {
        assert.equal(Number(await tasting.getAttribute('data-piece')), surprise+1)
        await page.keyboard.press('Enter')
        await waitFace('back')
        assert.equal(await note.textContent(), source.cookies[surprise].secret.replace(/\\r\\n?/g,'\\n'))
        await capture(title+'-secret')
        await page.keyboard.press('Enter')
        await waitFace('front')
        assert.equal(await note.textContent(), '')
      }
      await page.keyboard.press('Escape')
      await tasting.waitFor({ state: 'hidden' })
    }
    await page.locator('canvas').blur()
    await page.emulateMedia({ reducedMotion:'no-preference' })
    await ready()
    assert.ok(initial.equals(await page.screenshot()), 'Back lettering leaked to a neighbour')
  }
  if (mobile) {
    const input = await page.context().newCDPSession(page)
    const touch = (type, ...points) => input.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })),
    })
    await touch('touchStart', [198, 636])
    await touch('touchMove', [239, 569])
    await touch('touchEnd')
    await ready()
    const turned = await page.screenshot()
    assert.ok(!initial.equals(turned) && !await dialog.isVisible(), 'Dragging over mail must only turn the tin')
    await touch('touchStart', [90, 360], [222, 360])
    await touch('touchMove', [40, 337], [268, 395])
    await touch('touchEnd')
    await ready()
    assert.ok(!turned.equals(await page.screenshot()), 'Pinch must zoom')
    await page.touchscreen.tap(200, 360)
    await page.touchscreen.tap(200, 360)
    await ready()
    assert.ok(initial.equals(await page.screenshot()), 'Double-tap must restore the complete gift')
  } else {
    // Verify desktop mouse orbit, wheel zoom and double-click reset.
    await page.mouse.move(900, 500)
    await page.mouse.down()
    await page.mouse.move(960, 400, { steps: 3 })
    await page.mouse.up()
    await ready()
    const rotated = await page.screenshot()
    assert.ok(!rotated.equals(initial), 'Dragging must rotate the tin')
    await page.mouse.wheel(0, -390)
    await ready()
    const zoomed = await page.screenshot()
    assert.ok(!zoomed.equals(rotated), 'Wheel must zoom in')
    await page.mouse.dblclick(900, 500)
    await ready()
    assert.ok(initial.equals(await page.screenshot()), 'Double-click must restore the default composition')
    for (const view of ['side', 'macro', 'front']) {
      await page.evaluate(v => { location.hash = v }, view)
      await page.waitForSelector('canvas[data-view="' + view + '"]')
      await capture(view)
    }
  }
  if (file === files[0] || !files.length) {
    if (mobile) {
      // Tap before the biscuits finish, then rotate during loading. The tap
      // must survive the resize and must not pass through to the envelope.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector('canvas[data-lid=closed]')
      await page.touchscreen.tap(198, 636)
      await page.setViewportSize(landscape)
      await page.waitForSelector('canvas[data-view=default]')
      await page.setViewportSize(portrait)
      await ready()
      assert.ok(!await dialog.isVisible())
      await sameAfterReload(page, initial, await page.screenshot(), 'An early tap must open the complete gift')
    } else {
      const front = await page.screenshot()
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector('canvas[data-view=front]')
      // Wait for the freshly loaded WebGL canvas to reach the compositor.
      await ready()
      await sameAfterReload(page, front, await capture('bookmark'), 'A camera bookmark opens directly inside')
    }
  }
  await page.close()
  console.log(label + ' · lid, letter, pickup, turn, return, fonts, controls and layout OK')
}

try {
  for (const file of files.length ? files : ['gifts/moon.json']) {
    await proof(file, false)
    await proof(file, true)
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig, type UserConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { design } from './src/gift.ts'
import { scenes, type Pack, type SceneName } from './src/gift-types.ts'
import type { Biscuit } from './src/recipe.ts'
import { letterpress } from './tools/letterpress.ts'
import sample from './gifts/christmas.json' with { type: 'json' }

type Gift = { pieces: Biscuit[]; postmark: string; pack: Pack }
export const backgrounds = { linen: '#e6d3b5', stripe: '#dae3df', cotton: '#f3ead6', sage: '#ccd5c3' }
type Inserts = { parcel: string; fonts: ReturnType<typeof letterpress> }

export function tinBuild(round: boolean, gift: Gift, outDir: string, outputFileName = 'Cookie-Tin.html'): UserConfig {
  const { pack, postmark, pieces } = gift
  const parcel = JSON.stringify({ round, pieces, postmark, pack }).replaceAll('<', '\\u003c')
  const fonts = letterpress(pack.card, postmark, pack.secrets.join(''))
  return viewer(pack.scene, pack.paper === 'christmas' ? scenes[pack.scene!].ground : backgrounds[pack.paper],
    outDir, outputFileName, { parcel, fonts })
}

// Pre-render the same viewer once per scene, without a sample or a private letter.
export function tinTemplate(scene?: SceneName) {
  return viewer(scene, scene ? scenes[scene].ground : '__TIN_GROUND__', 'dist', 'cookie-tin.template.html')
}

function viewer(scene: SceneName | undefined, ground: string, outDir: string, outputFileName: string,
  inserts?: Inserts): UserConfig {
  const setting = scenes[scene ?? 'morning']
  return {
    // Resolve one table at build time, not four model sets in every gift.
    resolve: { alias: { '#winter-scene': fileURLToPath(new URL('./src/' + setting.table + '.ts', import.meta.url)) } },
    define: { __CHRISTMAS__: JSON.stringify(Boolean(scene)) },
    plugins: [
      {
        // The unprocessed index.html is a shortcut, not an executable TS app.
        name: 'app-entry',
        transformIndexHtml: {
          order: 'pre',
          handler(html, context) {
            if (context.server) html = html.replace('</head>', '<link rel="icon" href="data:,"></head>')
            return html
              .replace(/<script id="raw-file">[^<]*<\/script>/, '<script type="module" src="/src/main.ts"></script>')
              .replace('<body>', scene ? '<body data-scene="' + scene + '">' : '<body>')
              .replaceAll('#e6d3b5', ground)
          },
        },
      },
      {
        name: 'carry-license-notices',
        enforce: 'post',
        transformIndexHtml: {
          order: 'post',
          async handler(html) {
            const content = inserts
              ? '<style>' + (await inserts.fonts).css + '</style><script id="parcel" type="application/json">' +
                inserts.parcel + '</script>'
              : '<!--TIN_CONTENT-->'
            return html.replace('</head>', () => content + '</head>')
          },
        },
        generateBundle: {
          order: 'post',
          async handler(_, bundle) {
            const html = bundle['index.html']
            const notices = bundle['notices.md']
            if (html?.type !== 'asset' || notices?.type !== 'asset')
              throw new Error('Missing HTML or bundled dependency licenses')
            const [license, notice, fontBundle] = await Promise.all([
              readFile(new URL('./LICENSE', import.meta.url), 'utf8'),
              readFile(new URL('./NOTICE', import.meta.url), 'utf8'),
              inserts?.fonts,
            ])
            const embed = (id: string, text: string) => '<template id="' + id + '"><pre>' +
              text.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</pre></template>'
            html.source = String(html.source).replace('</body>', () =>
              embed('cookie-tin-license', license) +
              embed('third-party-notices', [notice, notices.source, fontBundle?.notices ?? '__TIN_NOTICES__'].join('\n\n')) + '</body>')
            delete bundle['notices.md']
          },
        },
      },
      viteSingleFile({ outputFileName }),
    ],
    publicDir: false,
    // A standalone gift has no external modules to preload.
    build: { outDir, emptyOutDir: false, target: 'es2022', modulePreload: false, license: { fileName: 'notices.md' } },
  }
}

export default defineConfig(() => {
  const gift = design(sample)
  return tinBuild(gift.round, gift, 'dist/Gifts/tin-christmas')
})

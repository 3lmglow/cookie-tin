import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig, type UserConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { design } from './src/gift.ts'
import { scenes, type Pack } from './src/gift-types.ts'
import type { Biscuit } from './src/recipe.ts'
import { letterpress } from './tools/letterpress.ts'
import sample from './gifts/christmas.json' with { type: 'json' }

type Gift = { pieces: Biscuit[]; postmark: string; pack: Pack }

export function tinBuild(round: boolean, gift: Gift, outDir: string, outputFileName = 'Cookie-Tin.html'): UserConfig {
  const { pack, postmark } = gift
  const parcel = JSON.stringify({ postmark, pack }).replaceAll('<', '\\u003c')
  const fonts = letterpress(pack.card, postmark, pack.secrets.join(''))
  const setting = scenes[pack.scene ?? 'morning']
  const paper = { linen: '#e6d3b5', stripe: '#dae3df', cotton: '#f3ead6', sage: '#ccd5c3', christmas: setting.ground }
  return {
    // Resolve one table at build time, not four model sets in every gift.
    resolve: { alias: { '#winter-scene': fileURLToPath(new URL('./src/' + setting.table + '.ts', import.meta.url)) } },
    define: {
      __BISCUITS__: JSON.stringify(gift.pieces),
      __ROUND__: JSON.stringify(round),
      __CHRISTMAS__: JSON.stringify(pack.paper === 'christmas'),
    },
    plugins: [
      {
        // The unprocessed index.html is a shortcut, not an executable TS app.
        name: 'app-entry',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html
              .replace(/<script id="raw-file">[^<]*<\/script>/, '<script type="module" src="/src/main.ts"></script>')
              .replace('<body>', pack.scene ? '<body data-scene="' + pack.scene + '">' : '<body>')
              .replaceAll('#e6d3b5', paper[pack.paper])
          },
        },
      },
      {
        name: 'carry-license-notices',
        enforce: 'post',
        transformIndexHtml: {
          order: 'post',
          async handler(html) {
            const { css } = await fonts
            return html.replace('</head>', () => (css ? '<style>' + css + '</style>' : '') +
              '<script id="parcel" type="application/json">' + parcel + '</script></head>')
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
              fonts,
            ])
            const embed = (id: string, text: string) => '<template id="' + id + '"><pre>' +
              text.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</pre></template>'
            html.source = String(html.source).replace('</body>', () =>
              embed('cookie-tin-license', license) +
              embed('third-party-notices', [notice, notices.source, fontBundle.notices].join('\n\n')) + '</body>')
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

import { build } from 'vite'
import { tinBuild } from '../vite.config.ts'
import { run } from './oven.mjs'

run(process.argv.slice(2), async (gift, outDir, fileName) => {
  await build({ ...tinBuild(gift.round, gift, outDir, fileName), configFile: false, logLevel: 'warn' })
}).catch(error => {
  console.error('Cookie Tin: ' + error.message)
  process.exitCode = 1
})

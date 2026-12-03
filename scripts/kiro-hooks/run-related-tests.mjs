// Kiro PostFileSave hook (see .kiro/hooks/related-tests.json).
//
// Runs the vitest files that import the saved file. On failure the output goes
// to stderr with a non-zero exit, so Kiro hands it back to the agent.

import { spawnSync } from 'node:child_process'

const file = process.argv[2]
if (!file) process.exit(0)

const onWindows = process.platform === 'win32'
const result = spawnSync(
  'npx',
  ['vitest', 'related', onWindows ? JSON.stringify(file) : file, '--run', '--passWithNoTests'],
  { encoding: 'utf8', shell: onWindows }
)

if (result.status === 0) {
  console.log(`vitest related passed for ${file}`)
  process.exit(0)
}

console.error(`${result.stdout ?? ''}${result.stderr ?? ''}`.slice(-6000))
process.exit(1)

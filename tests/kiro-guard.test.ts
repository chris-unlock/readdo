import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'

// The Kiro PreToolUse guard (.kiro/hooks/guard.json): exit 2 blocks, 0 allows.
function run(event: unknown): number | null {
  const input = typeof event === 'string' ? event : JSON.stringify(event)
  return spawnSync(process.execPath, ['scripts/kiro-hooks/guard.mjs'], { input, encoding: 'utf8' }).status
}

const shell = (command: string) => ({ tool_name: 'execute_pwsh', tool_input: { command } })
const write = (path: string) => ({ tool_name: 'fs_write', tool_input: { path } })

describe('kiro guard hook', () => {
  it.each([
    ['edit generated types (Windows path)', write('C:\\repo\\lib\\supabase\\types.ts'), 2],
    ['edit generated types', write('lib/supabase/types.ts'), 2],
    ['edit a page', write('app/page.tsx'), 0],
    ['regenerate types', shell('npm run db:types'), 0],
    ['db reset', shell('supabase db reset'), 2],
    ['db push dry run', shell('supabase db push --dry-run'), 0],
    ['db push', shell('npx supabase db push'), 2],
    ['read env file', shell('Get-Content .env.local'), 2],
    ['write env file', write('.env.local'), 2],
    ['read env example', write('.env.example'), 0],
    ['unparseable event fails open', 'not json', 0],
  ])('%s -> exit %i', (_name, event, expected) => {
    expect(run(event)).toBe(expected)
  })
})

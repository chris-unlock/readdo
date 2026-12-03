// Kiro PreToolUse guard (see .kiro/hooks/guard.json).
//
// Turns the hard rules in .kiro/steering/database.md and readdo.md into checks.
// Exit 2 blocks the tool call and Kiro shows stderr to the agent; exit 0 allows.
// The event arrives as JSON on stdin. Field names for paths and commands are not
// documented for every tool, so this reads the likely fields and falls back to
// the whole input. If the event cannot be parsed, it allows the call (fail open):
// the steering rules still apply, and a broken guard must not stop all work.

let raw = ''
for await (const chunk of process.stdin) raw += chunk

let event
try {
  event = JSON.parse(raw)
} catch {
  process.exit(0)
}

const input = event.tool_input ?? event.toolInput ?? {}
const toolName = String(event.tool_name ?? event.toolName ?? '')
const isShell = /exec|shell|bash|pwsh|command/i.test(toolName) || typeof input.command === 'string'

const subject = String(
  isShell
    ? (input.command ?? JSON.stringify(input))
    : (input.path ?? input.file_path ?? input.filePath ?? JSON.stringify(input))
).replace(/\\/g, '/')

function block(message) {
  console.error(`Blocked by .kiro/hooks/guard.json: ${message}`)
  process.exit(2)
}

if (!isShell && /lib\/supabase\/types\.ts$/.test(subject)) {
  block('lib/supabase/types.ts is generated. Run `npm run db:types` instead of editing it.')
}

if (/(^|[\/\s"'])\.env\.local\b/.test(subject)) {
  block('Do not read or write .env.local or other credential files.')
}

if (isShell && /\bsupabase\b[^\n;|&]*\bdb\s+reset\b/.test(subject)) {
  block('`supabase db reset` wipes local data. Ask the owner first.')
}

if (isShell && /\bsupabase\b[^\n;|&]*\bdb\s+push\b/.test(subject) && !/--dry-run/.test(subject)) {
  block('Production changes go through the owner: they read `supabase db push --dry-run`, then run the push.')
}

process.exit(0)

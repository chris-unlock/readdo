export function latestLocalMigration(dir: string): string | null
export function compareVersions(a: string, b: string): number
export function fetchRemoteVersion(options: {
  url: string
  key: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<{ version: string; problem?: undefined } | { problem: string; version?: undefined }>
export function evaluate(input: {
  required: string
  remote?: string
  problem?: string
}): { ok: boolean; message: string }

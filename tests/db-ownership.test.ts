import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

// Database-level ownership check for private notes, against the LOCAL Docker
// stack only. Skipped unless all three variables are set. Even then it refuses
// to run against any host other than localhost, so it can never create users
// in the hosted project. It never reads .env.local.
//
//   READDO_TEST_SUPABASE_URL        e.g. http://127.0.0.1:54321
//   READDO_TEST_PUBLISHABLE_KEY     local publishable (anon) key
//   READDO_TEST_SERVICE_ROLE_KEY    local service-role key
//
// Values come from `supabase status -o env`. See .kiro/specs/02-private-notes/tasks.md (T7).

const url = process.env.READDO_TEST_SUPABASE_URL
const publishableKey = process.env.READDO_TEST_PUBLISHABLE_KEY
const serviceKey = process.env.READDO_TEST_SERVICE_ROLE_KEY
const enabled = Boolean(url && publishableKey && serviceKey)

const noSession = { auth: { persistSession: false, autoRefreshToken: false } }

type TestUser = { id: string; client: SupabaseClient; entryId: string }

describe.skipIf(!enabled)('notes ownership in the database (local stack)', () => {
  let admin: SupabaseClient
  let a: TestUser
  let b: TestUser
  const createdUserIds: string[] = []

  async function createUser(label: string): Promise<TestUser> {
    const email = `readdo-test-${label}-${randomUUID()}@example.invalid`
    const password = randomUUID()

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`)
    createdUserIds.push(data.user.id)

    const client = createClient(url!, publishableKey!, noSession)
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw new Error(`could not sign in test user: ${signIn.error.message}`)

    // Seed a source and an entry for this user, bypassing row-level security.
    const sub = await admin
      .from('subscriptions')
      .insert({ user_id: data.user.id, feed_url: `https://example.invalid/${label}`, title: label })
      .select('id')
      .single()
    if (sub.error) throw new Error(sub.error.message)

    const entry = await admin
      .from('feed_entries')
      .insert({
        subscription_id: sub.data.id,
        user_id: data.user.id,
        entry_key: `${label}-1`,
        title: `${label} entry`,
        link: `https://example.invalid/${label}/1`,
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (entry.error) throw new Error(entry.error.message)

    return { id: data.user.id, client, entryId: entry.data.id }
  }

  beforeAll(async () => {
    const host = new URL(url!).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`Refusing to run: ${host} is not the local Supabase stack.`)
    }

    admin = createClient(url!, serviceKey!, noSession)
    a = await createUser('a')
    b = await createUser('b')

    const seeded = await admin
      .from('notes')
      .insert({ user_id: a.id, entry_id: a.entryId, body: 'A private note' })
    if (seeded.error) throw new Error(seeded.error.message)
  }, 60_000)

  afterAll(async () => {
    // Deleting the users cascades to their sources, entries and notes.
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id)
  }, 60_000)

  const noteOfA = () =>
    admin.from('notes').select('body').eq('user_id', a.id).eq('entry_id', a.entryId).maybeSingle()

  it('control: the owner can read their own note', async () => {
    const { data, error } = await a.client.from('notes').select('body').eq('entry_id', a.entryId)
    expect(error).toBeNull()
    expect(data).toEqual([{ body: 'A private note' }])
  })

  it('control: a user can write a note on their own entry', async () => {
    const { error } = await b.client
      .from('notes')
      .insert({ user_id: b.id, entry_id: b.entryId, body: 'B own note' })
    expect(error).toBeNull()
  })

  it('another user cannot read the note or the entry it belongs to', async () => {
    const notes = await b.client.from('notes').select('body').eq('entry_id', a.entryId)
    expect(notes.error).toBeNull()
    expect(notes.data).toEqual([])

    const entries = await b.client.from('feed_entries').select('id').eq('id', a.entryId)
    expect(entries.data).toEqual([])
  })

  it('another user cannot change or delete the note', async () => {
    const update = await b.client
      .from('notes')
      .update({ body: 'hacked' })
      .eq('entry_id', a.entryId)
      .select()
    expect(update.data ?? []).toEqual([])

    const del = await b.client.from('notes').delete().eq('entry_id', a.entryId).select()
    expect(del.data ?? []).toEqual([])

    expect((await noteOfA()).data).toEqual({ body: 'A private note' })
  })

  it('another user cannot attach a note to someone else’s entry', async () => {
    // As themselves, on an entry they cannot see
    const asSelf = await b.client
      .from('notes')
      .insert({ user_id: b.id, entry_id: a.entryId, body: 'sneaky' })
    expect(asSelf.error).not.toBeNull()

    // Pretending to be the owner
    const asOwner = await b.client
      .from('notes')
      .insert({ user_id: a.id, entry_id: a.entryId, body: 'forged' })
    expect(asOwner.error).not.toBeNull()

    expect((await noteOfA()).data).toEqual({ body: 'A private note' })
  })

  it('the database rejects empty and oversize notes even if the app is bypassed', async () => {
    const empty = await b.client
      .from('notes')
      .update({ body: '' })
      .eq('entry_id', b.entryId)
    expect(empty.error).not.toBeNull()

    const tooLong = await b.client
      .from('notes')
      .update({ body: 'x'.repeat(20_001) })
      .eq('entry_id', b.entryId)
    expect(tooLong.error).not.toBeNull()
  })

  it('a signed-out client sees nothing', async () => {
    const anon = createClient(url!, publishableKey!, noSession)
    const { data } = await anon.from('notes').select('body')
    expect(data ?? []).toEqual([])
  })
})

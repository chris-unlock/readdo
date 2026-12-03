import 'server-only'
import { fetchFeedXml } from './fetch'

export type ResolvedFeed = {
  /** The feed URL to store on the subscription (after discovery, if any). */
  feedUrl: string
  /** The feed document, already fetched under the safe fetch policy. */
  xml: string
}

/**
 * Turn what the reader typed into a feed URL and its XML.
 *
 * Placeholder until spec 03 task "website discovery" lands: today it treats
 * the input as a feed URL. With `discover: true` it will also accept a website
 * URL and find the site's feed. OPML import passes `discover: false`.
 */
export async function resolveFeed(
  inputUrl: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  opts: { discover: boolean }
): Promise<ResolvedFeed> {
  const xml = await fetchFeedXml(inputUrl)
  return { feedUrl: inputUrl, xml }
}

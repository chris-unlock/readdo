import MarkdownIt from 'markdown-it'

/**
 * Renders a reader's private note to HTML.
 *
 * Note text is untrusted, so the renderer is locked down rather than cleaned up
 * afterwards:
 *   - html: false       raw HTML in a note is escaped and shown as text
 *   - image rule off    a note cannot make the browser request a third-party URL
 *   - link allowlist    only http:, https: and mailto: become links; anything
 *                       else (javascript:, data:, vbscript:, relative) stays text
 *   - links open in a new tab with rel="noopener noreferrer nofollow"
 *
 * The output is safe by construction, so it is used directly with
 * dangerouslySetInnerHTML. tests/markdown.test.ts attacks it with known payloads.
 */
const md = new MarkdownIt({
  html: false,
  linkify: true,
  // A single Enter starts a new line, as readers expect in a notes box.
  breaks: true,
  typographer: false,
})

md.disable('image')

md.validateLink = (url: string) => /^(https?:|mailto:)/i.test(url.trim())

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank')
  tokens[idx].attrSet('rel', 'noopener noreferrer nofollow')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

export function renderMarkdown(source: string): string {
  return md.render(source)
}

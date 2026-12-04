import { describe, expect, it } from 'vitest'
import { displaySourceTitle } from '@/lib/source-title'

describe('displaySourceTitle', () => {
  it.each([
    ['Jalopnik - Obsessed with the culture of cars', 'https://www.jalopnik.com/', 'Jalopnik'],
    ['The Verge - Tech news', 'https://www.theverge.com', 'The Verge'],
    ['Daring Fireball | Gruber', 'https://daringfireball.net/', 'Daring Fireball'],
    ['Kottke: home of fine hypertext', 'https://kottke.org', 'Kottke'],
  ])('shortens %s when the name matches the site', (title, url, expected) => {
    expect(displaySourceTitle(title, url)).toBe(expected)
  })

  it.each([
    // The part before the dash is not the site's name: keep everything.
    ['Notes - On Writing', 'https://example.com'],
    ['Apple - Newsroom', 'https://www.nytimes.com'],
    // No separator, or no usable URL.
    ['The Verge', 'https://www.theverge.com'],
    ['Jalopnik - Obsessed with the culture of cars', null],
    ['Jalopnik - Obsessed with the culture of cars', 'not a url'],
    // Hosted platforms: the host word is the platform, not the publication.
    ['Substack - Weekly', 'https://someone.substack.com/feed'],
  ])('keeps %s', (title, url) => {
    expect(displaySourceTitle(title, url)).toBe(title)
  })

  it('uses the feed URL when the site URL is missing', () => {
    expect(displaySourceTitle('Jalopnik - Cars', null, 'https://www.jalopnik.com/feed/')).toBe('Jalopnik')
  })
})

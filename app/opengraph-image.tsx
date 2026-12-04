import { ImageResponse } from 'next/og'

// Share image for every page: the reader's frame (blue top rule, grey chrome),
// the wordmark and the headline from the sign-in page. Colours are the light
// tokens in app/globals.css. next/og only bundles Geist Regular, so there is no
// bold here. Built at build time; the proxy lets it through.

export const alt = 'readdo. Read what you want. Then be done.'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#ffffff',
          color: '#222222',
          borderTop: '16px solid #2251a3',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            height: 120,
            padding: '0 72px',
            background: '#f0f0f0',
            borderBottom: '2px solid #c8c8c8',
            fontSize: 64,
          }}
        >
          <span>read</span>
          <span style={{ color: '#2251a3' }}>do</span>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            flex: 1,
            padding: '0 72px',
            fontSize: 76,
            lineHeight: 1.15,
          }}
        >
          <div>Read what you want.</div>
          <div>Then be done.</div>
        </div>
      </div>
    ),
    { ...size }
  )
}

import { ImageResponse } from 'next/og'

// Apple touch icon (180 px). Same lettermark as app/icon.tsx; iOS rounds the
// corners itself, so the background is a full square.
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#18181b',
          color: '#fafafa',
          fontSize: 96,
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        R
      </div>
    ),
    { ...size }
  )
}

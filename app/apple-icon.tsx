import { ImageResponse } from 'next/og'
import { Lettermark } from '@/lib/lettermark'

// Apple touch icon (180 px). Same lettermark as app/icon.tsx; iOS rounds the
// corners itself, so the background is a full square.

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(<Lettermark px={180} />, { ...size })
}

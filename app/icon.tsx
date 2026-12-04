import { ImageResponse } from 'next/og'
import { Lettermark } from '@/lib/lettermark'

// Favicon and install icon (lettermark in lib/lettermark.tsx).
// Served at /icon/192 and /icon/512 (referenced by app/manifest.ts).

const SIZES = [192, 512] as const

export function generateImageMetadata() {
  return SIZES.map((px) => ({
    id: String(px),
    contentType: 'image/png',
    size: { width: px, height: px },
  }))
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id) === 512 ? 512 : 192
  return new ImageResponse(<Lettermark px={px} />, { width: px, height: px })
}

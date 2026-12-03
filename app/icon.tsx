import { ImageResponse } from 'next/og'

// Readdo lettermark: a light "R" on zinc-900, full bleed. The letter sits well
// inside the central 80% safe zone so the same PNG works as a maskable icon.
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
          fontSize: Math.round(px * 0.5),
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        R
      </div>
    ),
    { width: px, height: px }
  )
}

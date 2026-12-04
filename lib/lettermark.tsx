// Readdo lettermark for icons: "rd" in the dark-mode wordmark colours
// (--paper, --ink and --link from app/globals.css), full bleed. The letters
// sit well inside the central 80% safe zone so the PNG works as a maskable icon.
// Regular weight: next/og only bundles Geist Regular.
export function Lettermark({ px }: { px: number }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#151515',
        color: '#e8e8e8',
        fontSize: Math.round(px * 0.5),
        lineHeight: 1,
      }}
    >
      <span>r</span>
      <span style={{ color: '#8db2f5' }}>d</span>
    </div>
  )
}

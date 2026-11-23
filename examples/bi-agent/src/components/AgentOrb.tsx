export default function AgentOrb({ size = 112 }: { size?: number }) {
  return (
    <div
      aria-hidden
      className="rounded-full motion-safe:animate-[agent-orb_6s_ease-in-out_infinite]"
      style={{
        width: size,
        height: size,
        background:
          'radial-gradient(circle at 62% 38%, #ffb347 0%, #ff7a45 32%, #ff5a5f 52%, rgba(255,150,150,0.35) 72%, rgba(255,255,255,0) 100%)',
        filter: 'blur(1px)',
      }}
    />
  )
}

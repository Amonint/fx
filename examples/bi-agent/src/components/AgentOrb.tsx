export default function AgentOrb({ size = 48 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="agent-orb inline-block shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  )
}

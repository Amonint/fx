export default function AgentOrb({ size = 32 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="bg-primary inline-block rounded-[4px]"
      style={{ width: size / 4, height: size / 4 }}
    />
  )
}

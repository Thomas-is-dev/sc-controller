export function mergeTelemetryFrames(previous, next) {
  const events = previous?.events?.events
  if (!events?.length) return next
  return {
    ...next,
    events: { events: [...events, ...(next.events?.events || [])] },
  }
}

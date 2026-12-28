let flight: Animation | undefined;

export function animateHop(stage: HTMLElement | null, mode: 'away' | 'normal'): void {
  if (!stage) return;
  flight?.cancel();
  const up = mode === 'away';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { transform: 'none', opacity: 1 },
    { transform: 'translateY(4%) scale(1.04,.92)', opacity: 1, offset: 0.2 },
    { transform: 'translate(9%,-14%) scale(.92) rotate(-5deg)', opacity: 1, offset: 0.52 },
    { transform: 'translate(28%,-47%) scale(.22) rotate(8deg)', opacity: 0 },
  ];
  // The native lease hides the actual window after take-off, releasing its hit region.
  flight = stage.animate(frames, {
    duration: reduced ? 150 : 500, direction: up ? 'normal' : 'reverse',
    fill: up ? 'forwards' : 'none', easing: 'cubic-bezier(.32,0,.45,1)',
  });
}

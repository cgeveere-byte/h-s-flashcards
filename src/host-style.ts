// Host frame helper — same idea as the TickTick plugin.
export function hostFrameStyle(style = {}) {
  const s = style || {};
  const bg = s.backgroundColor || 'rgba(0,0,0,0.55)';
  const opacity = s.opacity != null ? s.opacity : 1;
  let background = bg;
  if (opacity < 1 && typeof bg === 'string' && bg.startsWith('#')) {
    const hex = bg.slice(1);
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    background = `rgba(${r},${g},${b},${opacity})`;
  }
  const fonts = {
    inter: 'Inter, system-ui, sans-serif',
    jost: 'Jost, system-ui, sans-serif',
    'dm-serif': '"DM Serif Display", serif',
    jetbrains: '"JetBrains Mono", monospace',
  };
  return {
    background,
    color: s.color || '#fff',
    fontFamily: fonts[s.fontFamily] || fonts.jost,
    borderRadius: s.borderRadius != null ? s.borderRadius : 12,
    border: s.borderWidth ? `${s.borderWidth}px solid ${s.borderColor || 'rgba(255,255,255,0.1)'}` : undefined,
    boxShadow: s.shadowSize ? `0 ${s.shadowSize}px ${s.shadowSize * 2}px rgba(0,0,0,0.35)` : undefined,
    backdropFilter: s.blur ? `blur(${s.blur}px)` : undefined,
    overflow: 'hidden',
  };
}

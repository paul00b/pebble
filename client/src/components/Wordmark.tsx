/** Three stacked pebbles. */
export function PebbleGlyph({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M4 32.5c0-4 6.600-6.300 15.500-6.300 9.500 0 16.500 2.100 16.500 6.100 0 3.700-6.300 5.500-16 5.500S4 36.200 4 32.500z" fill="#14203a" />
      <path d="M8 21.800c0-4.200 5-6.600 12.300-6.600 7 0 11.900 2 11.900 6.100 0 3.900-5.100 5.700-12.200 5.700S8 25.700 8 21.800z" fill="#fff" />
      <path d="M12.500 9.600c0-4 3.300-7 8-7 4.500 0 7.300 2.500 7.300 6.300 0 4-3.200 6.300-7.700 6.300s-7.600-2-7.600-5.600z" fill="#14203a" />
    </svg>
  );
}

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <span className="flex select-none items-center gap-2 text-ink">
      <PebbleGlyph size={size * 1.3} />
      <span className="font-display leading-none" style={{ fontSize: size }}>
        Pebble
      </span>
    </span>
  );
}

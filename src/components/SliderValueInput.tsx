import React, { useEffect, useRef, useState } from 'react';

export interface SliderValueInputProps {
  /** Current raw slider value (same numeric space as `<input type="range">`). */
  value: number;
  /** Minimum slider value (also default clamp min when typing). */
  min: number;
  /** Maximum slider value (also default clamp max when typing). */
  max: number;
  /** Optional wider minimum allowed when typing directly (defaults to `min`). */
  inputMin?: number;
  /** Optional wider maximum allowed when typing directly (defaults to `max`). */
  inputMax?: number;
  /** Step used for ArrowUp / ArrowDown nudging (defaults to 1). Typed values are not snapped to coarse steps. */
  step?: number;
  /** Multiplier from raw value to displayed/typed value (e.g. `100` for `%`). Ignored if `toDisplay`/`fromDisplay` are provided. */
  displayScale?: number;
  /** Custom conversion from raw value -> displayed/typed value. */
  toDisplay?: (raw: number) => number;
  /** Custom conversion from displayed/typed value -> raw value. */
  fromDisplay?: (display: number) => number;
  /** Number of decimal places to display and round committed display values to (defaults to 0). */
  decimals?: number;
  /** Strip trailing fractional zeros when formatting (e.g. `1.0` -> `1`, `0.5` -> `0.5`). */
  trimTrailingZeros?: boolean;
  /** Optional unit suffix shown inside the value pill (e.g. `%`, `px`, `°`, `x`, `in`, `mm`, `cm`). */
  unit?: string;
  /** Compact styling for tight toolbar/dock bars. */
  compact?: boolean;
  /** Optional accessible label. */
  ariaLabel?: string;
  /** Optional HTML id for linking with a `<label htmlFor="...">`. */
  id?: string;
  /** Called with the validated raw numeric value. */
  onChange: (nextRaw: number) => void;
}

function cleanFloat(n: number): number {
  const rounded = Math.round(n * 1e6) / 1e6;
  return Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

function parseTypedNumber(rawText: string): number | null {
  const cleaned = rawText
    .trim()
    .replace(/[%°"x]|px|deg|ppi|dpi|in|mm|cm/gi, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '+' || cleaned === '.' || cleaned === '-.' || cleaned === '+.') {
    return null;
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export const SliderValueInput: React.FC<SliderValueInputProps> = ({
  value,
  min,
  max,
  inputMin,
  inputMax,
  step = 1,
  displayScale = 1,
  toDisplay,
  fromDisplay,
  decimals = 0,
  trimTrailingZeros = false,
  unit,
  compact = false,
  ariaLabel,
  id,
  onChange,
}) => {
  const clampMin = inputMin ?? min;
  const clampMax = inputMax ?? max;

  const rawToDisp = (raw: number) => (toDisplay ? toDisplay(raw) : raw * displayScale);
  const dispToRaw = (disp: number) => (fromDisplay ? fromDisplay(disp) : disp / displayScale);

  const formatNum = (raw: number): string => {
    const d = rawToDisp(raw);
    if (!Number.isFinite(d)) return '0';
    const safe = Math.abs(d) < 1e-9 ? 0 : d;
    if (decimals <= 0) {
      return String(Math.round(safe));
    }
    const fixed = safe.toFixed(decimals);
    if (trimTrailingZeros) {
      return fixed.replace(/\.?0+$/, '') || '0';
    }
    return fixed;
  };

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatNum(value));
  const inputRef = useRef<HTMLInputElement | null>(null);
  const valueAtFocusRef = useRef<number>(value);
  const canceledRef = useRef<boolean>(false);
  const justFocusedRef = useRef<boolean>(false);

  // Sync displayed value from props whenever not actively editing
  useEffect(() => {
    if (!isFocused) {
      setDraft(formatNum(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isFocused, unit, decimals, displayScale]);

  const commitDraft = (textToCommit: string) => {
    const parsedDisp = parseTypedNumber(textToCommit);
    if (parsedDisp === null) {
      setDraft(formatNum(value));
      return;
    }
    const factor = Math.pow(10, Math.max(0, decimals));
    const roundedDisp = Math.round(parsedDisp * factor) / factor;
    const rawCandidate = dispToRaw(roundedDisp);
    const clamped = cleanFloat(Math.min(clampMax, Math.max(clampMin, rawCandidate)));
    if (Math.abs(clamped - value) > 1e-9) {
      onChange(clamped);
    }
    setDraft(formatNum(clamped));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextText = e.target.value;
    setDraft(nextText);

    // Avoid live-emitting while user is mid-decimal (e.g. "1." or "-0.")
    const trimmed = nextText.trim();
    if (trimmed.endsWith('.') || trimmed === '-' || trimmed === '+') return;

    const parsedDisp = parseTypedNumber(nextText);
    if (parsedDisp === null) return;

    const rawCandidate = dispToRaw(parsedDisp);
    if (rawCandidate >= clampMin - 1e-9 && rawCandidate <= clampMax + 1e-9) {
      const factor = Math.pow(10, Math.max(0, decimals));
      const roundedDisp = Math.round(parsedDisp * factor) / factor;
      const clamped = cleanFloat(Math.min(clampMax, Math.max(clampMin, dispToRaw(roundedDisp))));
      if (Math.abs(clamped - value) > 1e-9) {
        onChange(clamped);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commitDraft(draft);
      setIsFocused(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      canceledRef.current = true;
      const orig = valueAtFocusRef.current;
      if (Math.abs(orig - value) > 1e-9) {
        onChange(orig);
      }
      setDraft(formatNum(orig));
      setIsFocused(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const mult = e.shiftKey ? 10 : 1;
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      const nextRaw = cleanFloat(Math.min(clampMax, Math.max(clampMin, value + dir * step * mult)));
      if (Math.abs(nextRaw - value) > 1e-9) {
        onChange(nextRaw);
      }
      setDraft(formatNum(nextRaw));
      requestAnimationFrame(() => inputRef.current?.select());
    }
  };

  const minFmtLen = formatNum(min).length;
  const maxFmtLen = formatNum(max).length;
  const maxDecimalLen =
    decimals > 0
      ? Math.max(
          String(Math.trunc(rawToDisp(min))).length,
          String(Math.trunc(rawToDisp(max))).length
        ) +
        1 +
        decimals
      : 0;
  const maxChars = Math.max(minFmtLen, maxFmtLen, maxDecimalLen, draft.length);
  const inputWidthCh = Math.max(2.6, Math.min(8.5, maxChars + 0.7));

  return (
    <label
      className={`slider-val-pill ${compact ? 'compact' : ''}`}
      title="Click to type a value (Enter to apply, Esc to cancel, ↑/↓ to nudge)"
    >
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        className="slider-val-input"
        style={{ width: `${inputWidthCh}ch` }}
        value={draft}
        aria-label={ariaLabel}
        spellCheck={false}
        autoComplete="off"
        onFocus={(e) => {
          setIsFocused(true);
          canceledRef.current = false;
          justFocusedRef.current = true;
          valueAtFocusRef.current = value;
          const formatted = formatNum(value);
          setDraft(formatted);
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onMouseUp={(e) => {
          if (justFocusedRef.current) {
            e.preventDefault();
            justFocusedRef.current = false;
          }
        }}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          setIsFocused(false);
          justFocusedRef.current = false;
          if (!canceledRef.current) {
            commitDraft(draft);
          }
          canceledRef.current = false;
        }}
      />
      {unit ? <span className="slider-val-unit">{unit}</span> : null}
    </label>
  );
};

import { h, Fragment, useEffect, useRef, useState } from '../core/reactive.js';
function cleanFloat(n) {
    const rounded = Math.round(n * 1e6) / 1e6;
    return Math.abs(rounded) < 1e-9 ? 0 : rounded;
}
function parseTypedNumber(rawText) {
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
export const SliderValueInput = ({ value, min, max, inputMin, inputMax, step = 1, displayScale = 1, toDisplay, fromDisplay, decimals = 0, trimTrailingZeros = false, unit, compact = false, ariaLabel, id, onChange, }) => {
    const clampMin = inputMin ?? min;
    const clampMax = inputMax ?? max;
    const rawToDisp = (raw) => (toDisplay ? toDisplay(raw) : raw * displayScale);
    const dispToRaw = (disp) => (fromDisplay ? fromDisplay(disp) : disp / displayScale);
    const formatNum = (raw) => {
        const d = rawToDisp(raw);
        if (!Number.isFinite(d))
            return '0';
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
    const [draft, setDraft] = useState(() => formatNum(value));
    const inputRef = useRef(null);
    const valueAtFocusRef = useRef(value);
    const canceledRef = useRef(false);
    const justFocusedRef = useRef(false);
    // Sync displayed value from props whenever not actively editing
    useEffect(() => {
        if (!isFocused) {
            setDraft(formatNum(value));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, isFocused, unit, decimals, displayScale]);
    const commitDraft = (textToCommit) => {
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
    const handleChange = (e) => {
        const nextText = e.target.value;
        setDraft(nextText);
        // Avoid live-emitting while user is mid-decimal (e.g. "1." or "-0.")
        const trimmed = nextText.trim();
        if (trimmed.endsWith('.') || trimmed === '-' || trimmed === '+')
            return;
        const parsedDisp = parseTypedNumber(nextText);
        if (parsedDisp === null)
            return;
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
    const handleKeyDown = (e) => {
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
    const maxDecimalLen = decimals > 0
        ? Math.max(String(Math.trunc(rawToDisp(min))).length, String(Math.trunc(rawToDisp(max))).length) +
            1 +
            decimals
        : 0;
    const maxChars = Math.max(minFmtLen, maxFmtLen, maxDecimalLen, draft.length);
    const inputWidthCh = Math.max(2.6, Math.min(8.5, maxChars + 0.7));
    return (h("label", { className: `slider-val-pill ${compact ? 'compact' : ''}`, title: "Click to type a value (Enter to apply, Esc to cancel, \u2191/\u2193 to nudge)" },
        h("input", { ref: inputRef, id: id, type: "text", inputMode: "decimal", className: "slider-val-input", style: { width: `${inputWidthCh}ch` }, value: draft, "aria-label": ariaLabel, spellCheck: false, autoComplete: "off", onFocus: (e) => {
                setIsFocused(true);
                canceledRef.current = false;
                justFocusedRef.current = true;
                valueAtFocusRef.current = value;
                const formatted = formatNum(value);
                setDraft(formatted);
                const el = e.currentTarget;
                requestAnimationFrame(() => el.select());
            }, onMouseUp: (e) => {
                if (justFocusedRef.current) {
                    e.preventDefault();
                    justFocusedRef.current = false;
                }
            }, onChange: handleChange, onKeyDown: handleKeyDown, onBlur: () => {
                setIsFocused(false);
                justFocusedRef.current = false;
                if (!canceledRef.current) {
                    commitDraft(draft);
                }
                canceledRef.current = false;
            } }),
        unit ? h("span", { className: "slider-val-unit" }, unit) : null));
};

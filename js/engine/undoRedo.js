import { useCallback, useEffect, useRef, useState } from '../core/reactive.js';
export function isMacPlatform() {
    if (typeof navigator === 'undefined')
        return false;
    return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}
export function undoShortcutLabel() {
    return isMacPlatform() ? '⌘Z' : 'Ctrl+Z';
}
export function redoShortcutLabel() {
    return isMacPlatform() ? '⇧⌘Z' : 'Ctrl+Shift+Z';
}
export function isUndoShortcut(e) {
    if (e.altKey)
        return false;
    const mod = e.metaKey || e.ctrlKey;
    if (!mod || e.shiftKey)
        return false;
    return e.key.toLowerCase() === 'z';
}
export function isRedoShortcut(e) {
    if (e.altKey)
        return false;
    const mod = e.metaKey || e.ctrlKey;
    if (!mod)
        return false;
    const key = e.key.toLowerCase();
    return (e.shiftKey && key === 'z') || (!e.shiftKey && key === 'y');
}
function getActiveBurstElement() {
    if (typeof document === 'undefined')
        return null;
    const el = document.activeElement;
    if (el instanceof HTMLTextAreaElement)
        return el;
    if (el instanceof HTMLInputElement) {
        const t = el.type;
        if (t === 'text' || t === 'search' || t === 'number' || t === 'color' || t === 'range') {
            return el;
        }
    }
    return null;
}
export function useUndoRedo(initialState, options = {}) {
    const [present, setPresent] = useState(initialState);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const presentRef = useRef(present);
    const pastRef = useRef([]);
    const futureRef = useRef([]);
    const txActiveRef = useRef(false);
    const txStartRef = useRef(null);
    const rangeDraggingRef = useRef(false);
    const lastMergeKeyRef = useRef(null);
    const lastMergeTimeRef = useRef(0);
    const optionsRef = useRef(options);
    optionsRef.current = options;
    const syncFlags = useCallback(() => {
        const nextUndo = pastRef.current.length > 0;
        const nextRedo = futureRef.current.length > 0;
        setHistoryState((prev) => prev.canUndo === nextUndo && prev.canRedo === nextRedo
            ? prev
            : { canUndo: nextUndo, canRedo: nextRedo });
    }, []);
    const pushPast = useCallback((entry) => {
        const limit = optionsRef.current.maxHistory ?? 80;
        const past = pastRef.current;
        past.push(entry);
        if (past.length > limit) {
            past.splice(0, past.length - limit);
        }
        futureRef.current = [];
        syncFlags();
    }, [syncFlags]);
    const beginTransaction = useCallback(() => {
        if (txActiveRef.current)
            return;
        txActiveRef.current = true;
        txStartRef.current = {
            value: presentRef.current,
            meta: optionsRef.current.getMeta?.(),
        };
        lastMergeKeyRef.current = null;
        lastMergeTimeRef.current = 0;
    }, []);
    const commitTransaction = useCallback(() => {
        if (!txActiveRef.current)
            return;
        txActiveRef.current = false;
        const start = txStartRef.current;
        txStartRef.current = null;
        if (start && !Object.is(start.value, presentRef.current)) {
            pushPast(start);
        }
        lastMergeKeyRef.current = null;
        lastMergeTimeRef.current = 0;
    }, [pushPast]);
    const set = useCallback((updater, setOpts) => {
        const prev = presentRef.current;
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (Object.is(next, prev))
            return;
        presentRef.current = next;
        setPresent(next);
        if (setOpts?.record === false) {
            return;
        }
        // Inside an explicit drag/slider transaction, defer history push until commitTransaction()
        if (txActiveRef.current) {
            return;
        }
        const mergeOpt = setOpts?.merge;
        let mergeKey = null;
        if (mergeOpt === false || mergeOpt === null) {
            mergeKey = null;
        }
        else if (typeof mergeOpt === 'string' || mergeOpt instanceof Element) {
            mergeKey = mergeOpt;
        }
        else {
            mergeKey = getActiveBurstElement();
        }
        const now = Date.now();
        const windowMs = optionsRef.current.mergeWindowMs ?? 650;
        if (mergeKey !== null &&
            lastMergeKeyRef.current === mergeKey &&
            now - lastMergeTimeRef.current < windowMs &&
            pastRef.current.length > 0) {
            futureRef.current = [];
            lastMergeTimeRef.current = now;
            syncFlags();
            return;
        }
        pushPast({
            value: prev,
            meta: optionsRef.current.getMeta?.(),
        });
        lastMergeKeyRef.current = mergeKey;
        lastMergeTimeRef.current = mergeKey !== null ? now : 0;
    }, [pushPast, syncFlags]);
    const replacePresent = useCallback((updater) => {
        set(updater, { record: false });
    }, [set]);
    const clearHistory = useCallback(() => {
        txActiveRef.current = false;
        txStartRef.current = null;
        rangeDraggingRef.current = false;
        pastRef.current = [];
        futureRef.current = [];
        lastMergeKeyRef.current = null;
        lastMergeTimeRef.current = 0;
        syncFlags();
    }, [syncFlags]);
    const undo = useCallback(() => {
        if (txActiveRef.current) {
            commitTransaction();
        }
        const prevEntry = pastRef.current.pop();
        if (!prevEntry)
            return false;
        futureRef.current.push({
            value: presentRef.current,
            meta: optionsRef.current.getMeta?.(),
        });
        presentRef.current = prevEntry.value;
        lastMergeKeyRef.current = null;
        lastMergeTimeRef.current = 0;
        setPresent(prevEntry.value);
        syncFlags();
        optionsRef.current.onRestore?.(prevEntry.value, prevEntry.meta, 'undo');
        return true;
    }, [commitTransaction, syncFlags]);
    const redo = useCallback(() => {
        if (txActiveRef.current) {
            commitTransaction();
        }
        const nextEntry = futureRef.current.pop();
        if (!nextEntry)
            return false;
        pastRef.current.push({
            value: presentRef.current,
            meta: optionsRef.current.getMeta?.(),
        });
        presentRef.current = nextEntry.value;
        lastMergeKeyRef.current = null;
        lastMergeTimeRef.current = 0;
        setPresent(nextEntry.value);
        syncFlags();
        optionsRef.current.onRestore?.(nextEntry.value, nextEntry.meta, 'redo');
        return true;
    }, [commitTransaction, syncFlags]);
    // Coalesce `<input type="range">` drags automatically & break text burst when clicking another element
    const autoRange = options.autoRangeTransaction ?? true;
    useEffect(() => {
        if (!autoRange)
            return;
        const onPointerDown = (e) => {
            if (lastMergeKeyRef.current !== null && e.target !== lastMergeKeyRef.current) {
                lastMergeKeyRef.current = null;
                lastMergeTimeRef.current = 0;
            }
            if (e.target instanceof HTMLInputElement && e.target.type === 'range') {
                rangeDraggingRef.current = true;
                beginTransaction();
            }
        };
        const onPointerEnd = () => {
            if (rangeDraggingRef.current) {
                rangeDraggingRef.current = false;
                commitTransaction();
            }
        };
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('pointerup', onPointerEnd, true);
        window.addEventListener('pointercancel', onPointerEnd, true);
        window.addEventListener('blur', onPointerEnd);
        return () => {
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('pointerup', onPointerEnd, true);
            window.removeEventListener('pointercancel', onPointerEnd, true);
            window.removeEventListener('blur', onPointerEnd);
        };
    }, [autoRange, beginTransaction, commitTransaction]);
    return {
        present,
        presentRef,
        set,
        replacePresent,
        undo,
        redo,
        canUndo: historyState.canUndo,
        canRedo: historyState.canRedo,
        beginTransaction,
        commitTransaction,
        clearHistory,
    };
}

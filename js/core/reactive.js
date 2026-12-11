// Lightweight, zero-dependency pure JavaScript reactive DOM renderer & hooks runtime.
// Preserves DOM node identity, canvas instances, input focus, pointer capture, and smooth range dragging.

export const Fragment = Symbol('Fragment');
const TEXT_TYPE = Symbol('Text');
const SVG_NS = 'http://www.w3.org/2000/svg';

const UNITLESS_STYLES = new Set([
  'animationIterationCount',
  'aspectRatio',
  'borderImageOutset',
  'borderImageSlice',
  'borderImageWidth',
  'boxFlex',
  'boxFlexGroup',
  'boxOrdinalGroup',
  'columnCount',
  'columns',
  'flex',
  'flexGrow',
  'flexPositive',
  'flexShrink',
  'flexNegative',
  'flexOrder',
  'gridArea',
  'gridRow',
  'gridRowEnd',
  'gridRowSpan',
  'gridRowStart',
  'gridColumn',
  'gridColumnEnd',
  'gridColumnSpan',
  'gridColumnStart',
  'fontWeight',
  'lineClamp',
  'lineHeight',
  'opacity',
  'order',
  'orphans',
  'scale',
  'tabSize',
  'widows',
  'zIndex',
  'zoom',
  'fillOpacity',
  'floodOpacity',
  'stopOpacity',
  'strokeDasharray',
  'strokeDashoffset',
  'strokeMiterlimit',
  'strokeOpacity',
  'strokeWidth',
]);

const SVG_ATTR_MAP = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeDashoffset: 'stroke-dashoffset',
  strokeOpacity: 'stroke-opacity',
  strokeMiterlimit: 'stroke-miterlimit',
  fillRule: 'fill-rule',
  fillOpacity: 'fill-opacity',
  clipRule: 'clip-rule',
  clipPath: 'clip-path',
  textAnchor: 'text-anchor',
  dominantBaseline: 'dominant-baseline',
  stopColor: 'stop-color',
  stopOpacity: 'stop-opacity',
};

const BOOLEAN_PROPS = new Set([
  'disabled',
  'checked',
  'selected',
  'multiple',
  'readOnly',
  'required',
  'hidden',
  'open',
  'muted',
  'playsInline',
  'autoFocus',
  'spellCheck',
]);

function flattenChildren(input, out) {
  for (let i = 0; i < input.length; i++) {
    const child = input[i];
    if (child === null || child === undefined || typeof child === 'boolean') {
      continue;
    }
    if (Array.isArray(child)) {
      flattenChildren(child, out);
    } else if (typeof child === 'object' && child.type !== undefined) {
      out.push(child);
    } else {
      out.push({
        type: TEXT_TYPE,
        props: { nodeValue: String(child) },
        key: undefined,
      });
    }
  }
}

export function h(type, rawProps, ...rawChildren) {
  const props = rawProps ? { ...rawProps } : {};
  const key = props.key !== undefined ? props.key : undefined;
  if ('key' in props) delete props.key;

  const children = [];
  if (rawChildren.length > 0) {
    flattenChildren(rawChildren, children);
  } else if (props.children !== undefined) {
    const existing = Array.isArray(props.children) ? props.children : [props.children];
    flattenChildren(existing, children);
  }
  props.children = children;

  return { type, props, key };
}

// ============================================================
// HOOKS STATE & SCHEDULER
// ============================================================
let currentInstance = null;
let currentHookIndex = 0;

const dirtyInstances = new Set();
let flushScheduled = false;
let pendingEffects = [];

function depsChanged(prev, next) {
  if (!prev || !next) return true;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i++) {
    if (!Object.is(prev[i], next[i])) return true;
  }
  return false;
}

function scheduleUpdate(inst) {
  if (!inst || !inst.mounted) return;
  dirtyInstances.add(inst);
  if (!flushScheduled) {
    flushScheduled = true;
    queueMicrotask(flushUpdates);
  }
}

function flushUpdates() {
  flushScheduled = false;
  if (dirtyInstances.size === 0) return;

  // Sort shallowest components first so parents reconcile before children
  const batch = Array.from(dirtyInstances).sort((a, b) => a.depth - b.depth);
  dirtyInstances.clear();

  for (let i = 0; i < batch.length; i++) {
    const inst = batch[i];
    if (!inst.mounted) continue;
    updateComponentInstance(inst);
  }

  flushEffects();
}

function flushEffects() {
  if (pendingEffects.length === 0) return;
  const queue = pendingEffects;
  pendingEffects = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (!item.inst.mounted) continue;
    if (typeof item.hook.cleanup === 'function') {
      try {
        item.hook.cleanup();
      } catch (err) {
        console.error('Effect cleanup error:', err);
      }
      item.hook.cleanup = null;
    }
    try {
      const cleanup = item.fn();
      if (typeof cleanup === 'function') {
        item.hook.cleanup = cleanup;
      }
    } catch (err) {
      console.error('Effect error:', err);
    }
  }
}

export function useState(initial) {
  const inst = currentInstance;
  const idx = currentHookIndex++;
  if (inst.hooks.length <= idx) {
    const val = typeof initial === 'function' ? initial() : initial;
    const hook = {
      kind: 'state',
      value: val,
      setter(next) {
        const computed = typeof next === 'function' ? next(hook.value) : next;
        if (!Object.is(computed, hook.value)) {
          hook.value = computed;
          scheduleUpdate(inst);
        }
      },
    };
    inst.hooks.push(hook);
  }
  const hook = inst.hooks[idx];
  return [hook.value, hook.setter];
}

export function useRef(initial) {
  const inst = currentInstance;
  const idx = currentHookIndex++;
  if (inst.hooks.length <= idx) {
    inst.hooks.push({ kind: 'ref', ref: { current: initial } });
  }
  return inst.hooks[idx].ref;
}

export function useMemo(factory, deps) {
  const inst = currentInstance;
  const idx = currentHookIndex++;
  if (inst.hooks.length <= idx) {
    const value = factory();
    inst.hooks.push({ kind: 'memo', value, deps });
    return value;
  }
  const hook = inst.hooks[idx];
  if (depsChanged(hook.deps, deps)) {
    hook.value = factory();
    hook.deps = deps;
  }
  return hook.value;
}

export function useCallback(fn, deps) {
  return useMemo(() => fn, deps);
}

export function useEffect(fn, deps) {
  const inst = currentInstance;
  const idx = currentHookIndex++;
  if (inst.hooks.length <= idx) {
    const hook = { kind: 'effect', deps, cleanup: null };
    inst.hooks.push(hook);
    pendingEffects.push({ inst, hook, fn });
    return;
  }
  const hook = inst.hooks[idx];
  if (deps === undefined || depsChanged(hook.deps, deps)) {
    hook.deps = deps;
    pendingEffects.push({ inst, hook, fn });
  }
}

// ============================================================
// DOM PROPERTY / EVENT HELPERS
// ============================================================
function isTextLikeInput(el) {
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  const t = (el.type || 'text').toLowerCase();
  return t !== 'checkbox' && t !== 'radio' && t !== 'file';
}

function resolveEventName(propName, el) {
  if (propName === 'onDoubleClick') return 'dblclick';
  if (propName === 'onChange') {
    return isTextLikeInput(el) ? 'input' : 'change';
  }
  return propName.slice(2).toLowerCase();
}

function setRefValue(ref, value) {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
  } else if (typeof ref === 'object' && 'current' in ref) {
    ref.current = value;
  }
}

function setEventListener(el, propName, nextHandler) {
  const evtName = resolveEventName(propName, el);
  if (!el.__handlers) el.__handlers = {};
  const existing = el.__handlers[propName];

  if (!nextHandler) {
    if (existing) {
      el.removeEventListener(existing.evtName, existing.wrapper, existing.options);
      delete el.__handlers[propName];
    }
    return;
  }

  if (existing && existing.evtName === evtName) {
    existing.fn = nextHandler;
    return;
  }

  if (existing) {
    el.removeEventListener(existing.evtName, existing.wrapper, existing.options);
  }

  const record = {
    evtName,
    fn: nextHandler,
    options: evtName === 'wheel' ? { passive: false } : false,
    wrapper(e) {
      if (!('nativeEvent' in e)) {
        try {
          Object.defineProperty(e, 'nativeEvent', { value: e, configurable: true });
        } catch {
          // ignore non-configurable events
        }
      }
      record.fn(e);
    },
  };
  el.__handlers[propName] = record;
  el.addEventListener(evtName, record.wrapper, record.options);
}

function applyStyle(el, prevStyle, nextStyle) {
  const prev = prevStyle || {};
  const next = nextStyle || {};
  const styleObj = el.style;

  for (const key in prev) {
    if (!(key in next) || next[key] === undefined || next[key] === null) {
      if (key.startsWith('--')) {
        styleObj.removeProperty(key);
      } else {
        styleObj[key] = '';
      }
    }
  }

  for (const key in next) {
    const val = next[key];
    if (val === prev[key]) continue;
    if (val === undefined || val === null || val === false) {
      if (key.startsWith('--')) {
        styleObj.removeProperty(key);
      } else {
        styleObj[key] = '';
      }
    } else if (key.startsWith('--')) {
      styleObj.setProperty(key, String(val));
    } else if (typeof val === 'number' && !UNITLESS_STYLES.has(key)) {
      styleObj[key] = `${val}px`;
    } else {
      styleObj[key] = String(val);
    }
  }
}

function applyProp(el, key, prevVal, nextVal, isSvg) {
  if (key === 'children' || key === 'key' || key === 'ref') return;

  if (key.startsWith('on') && key.length > 2 && key[2] === key[2].toUpperCase()) {
    setEventListener(el, key, nextVal);
    return;
  }

  if (key === 'style') {
    applyStyle(el, prevVal, nextVal);
    return;
  }

  if (key === 'dangerouslySetInnerHTML') {
    const nextHtml = nextVal && nextVal.__html != null ? String(nextVal.__html) : '';
    if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
    return;
  }

  if (key === 'className' || key === 'class') {
    const cls = nextVal ? String(nextVal) : '';
    if (isSvg) {
      if (cls) el.setAttribute('class', cls);
      else el.removeAttribute('class');
    } else if (el.className !== cls) {
      el.className = cls;
    }
    return;
  }

  if (key === 'htmlFor') {
    if (nextVal != null && nextVal !== false) el.setAttribute('for', String(nextVal));
    else el.removeAttribute('for');
    return;
  }

  if (key === 'value' || key === 'defaultValue') {
    if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.tagName !== 'SELECT') {
      if (nextVal == null || nextVal === false) el.removeAttribute('value');
      else el.setAttribute('value', String(nextVal));
      if ('value' in el) el.value = nextVal == null ? '' : String(nextVal);
    }
    return;
  }

  if (key === 'checked') {
    el.checked = Boolean(nextVal);
    return;
  }

  if (key === 'spellCheck') {
    el.spellcheck = Boolean(nextVal);
    el.setAttribute('spellcheck', String(Boolean(nextVal)));
    return;
  }

  if (BOOLEAN_PROPS.has(key)) {
    const propName = key === 'readOnly' ? 'readOnly' : key;
    if (propName in el) {
      el[propName] = Boolean(nextVal);
    }
    if (nextVal) el.setAttribute(key.toLowerCase(), '');
    else el.removeAttribute(key.toLowerCase());
    return;
  }

  const attrName = isSvg && SVG_ATTR_MAP[key] ? SVG_ATTR_MAP[key] : key;
  if (nextVal === null || nextVal === undefined || nextVal === false) {
    el.removeAttribute(attrName);
  } else if (nextVal === true) {
    el.setAttribute(attrName, '');
  } else {
    el.setAttribute(attrName, String(nextVal));
  }
}

function syncFormValue(el, props) {
  if (!props) return;
  if ('value' in props) {
    const v = props.value == null ? '' : String(props.value);
    if (el.tagName === 'SELECT') {
      if (el.value !== v) el.value = v;
    } else if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      if (el.type !== 'file' && el.value !== v) {
        // Avoid clobbering intermediate decimal typing in focused number inputs (e.g. "5.0")
        if (
          el.type === 'number' &&
          document.activeElement === el &&
          el.value !== '' &&
          v !== '' &&
          Number(el.value) === Number(v)
        ) {
          // leave user's exact typed formatting intact while focused
        } else {
          el.value = v;
        }
      }
    }
  } else if ('defaultValue' in props && !el.__defaultValueApplied) {
    el.value = props.defaultValue == null ? '' : String(props.defaultValue);
    el.__defaultValueApplied = true;
  }
  if ('checked' in props) {
    const c = Boolean(props.checked);
    if (el.checked !== c) el.checked = c;
  }
}

function applyAllProps(el, prevProps, nextProps, isSvg) {
  const prev = prevProps || {};
  const next = nextProps || {};

  // Ensure input type is set before attaching onChange (which depends on input type!)
  if ('type' in next && prev.type !== next.type && el.tagName === 'INPUT') {
    el.setAttribute('type', String(next.type));
  }

  // Remove dropped props
  for (const key in prev) {
    if (!(key in next)) {
      applyProp(el, key, prev[key], null, isSvg);
    }
  }

  // Set updated props (min/max/step before value)
  for (const key in next) {
    if (key === 'type' && el.tagName === 'INPUT') continue;
    if (prev[key] !== next[key] || key === 'style' || key === 'checked') {
      applyProp(el, key, prev[key], next[key], isSvg);
    }
  }
}

// ============================================================
// TREE RECONCILIATION
// ============================================================
function getFirstDom(inst) {
  if (!inst) return null;
  if (inst.kind === 'text' || inst.kind === 'host') return inst.dom;
  if (inst.kind === 'component') return getFirstDom(inst.childInst);
  if (inst.kind === 'fragment') {
    for (let i = 0; i < inst.children.length; i++) {
      const d = getFirstDom(inst.children[i]);
      if (d) return d;
    }
  }
  return null;
}

function getLastDom(inst) {
  if (!inst) return null;
  if (inst.kind === 'text' || inst.kind === 'host') return inst.dom;
  if (inst.kind === 'component') return getLastDom(inst.childInst);
  if (inst.kind === 'fragment') {
    for (let i = inst.children.length - 1; i >= 0; i--) {
      const d = getLastDom(inst.children[i]);
      if (d) return d;
    }
  }
  return null;
}

function collectDomNodes(inst, out) {
  if (!inst) return;
  if (inst.kind === 'text' || inst.kind === 'host') {
    if (inst.dom) out.push(inst.dom);
    return;
  }
  if (inst.kind === 'component') {
    collectDomNodes(inst.childInst, out);
    return;
  }
  if (inst.kind === 'fragment') {
    for (let i = 0; i < inst.children.length; i++) {
      collectDomNodes(inst.children[i], out);
    }
  }
}

function moveInstanceDom(inst, parentDom, beforeNode) {
  const nodes = [];
  collectDomNodes(inst, nodes);
  let cursor = beforeNode || null;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.parentNode !== parentDom || n.nextSibling !== cursor) {
      parentDom.insertBefore(n, cursor);
    }
    cursor = n;
  }
}

function unmountInstance(inst, removeFromDom = true) {
  if (!inst) return;

  if (inst.kind === 'text') {
    if (removeFromDom && inst.dom && inst.dom.parentNode) {
      inst.dom.parentNode.removeChild(inst.dom);
    }
    return;
  }

  if (inst.kind === 'host') {
    if (inst.props && inst.props.ref) {
      setRefValue(inst.props.ref, null);
    }
    for (let i = 0; i < inst.children.length; i++) {
      unmountInstance(inst.children[i], false);
    }
    if (removeFromDom && inst.dom && inst.dom.parentNode) {
      inst.dom.parentNode.removeChild(inst.dom);
    }
    return;
  }

  if (inst.kind === 'fragment') {
    for (let i = 0; i < inst.children.length; i++) {
      unmountInstance(inst.children[i], removeFromDom);
    }
    return;
  }

  if (inst.kind === 'component') {
    inst.mounted = false;
    dirtyInstances.delete(inst);
    for (let i = 0; i < inst.hooks.length; i++) {
      const hk = inst.hooks[i];
      if (hk.kind === 'effect' && typeof hk.cleanup === 'function') {
        try {
          hk.cleanup();
        } catch (err) {
          console.error('Unmount cleanup error:', err);
        }
        hk.cleanup = null;
      }
    }
    unmountInstance(inst.childInst, removeFromDom);
  }
}

function mountVNode(vnode, parentDom, beforeNode, isSvg, depth) {
  if (vnode === null || vnode === undefined || typeof vnode === 'boolean') {
    return null;
  }

  if (typeof vnode !== 'object' || vnode.type === undefined) {
    vnode = { type: TEXT_TYPE, props: { nodeValue: String(vnode) }, key: undefined };
  }

  // Text node
  if (vnode.type === TEXT_TYPE) {
    const dom = document.createTextNode(vnode.props.nodeValue);
    parentDom.insertBefore(dom, beforeNode || null);
    return { kind: 'text', type: TEXT_TYPE, props: vnode.props, key: vnode.key, dom };
  }

  // Fragment
  if (vnode.type === Fragment) {
    const children = [];
    const vChildren = vnode.props.children || [];
    for (let i = 0; i < vChildren.length; i++) {
      const childInst = mountVNode(vChildren[i], parentDom, beforeNode, isSvg, depth + 1);
      if (childInst) children.push(childInst);
    }
    return {
      kind: 'fragment',
      type: Fragment,
      props: vnode.props,
      key: vnode.key,
      children,
    };
  }

  // Function component
  if (typeof vnode.type === 'function') {
    const inst = {
      kind: 'component',
      type: vnode.type,
      props: vnode.props,
      key: vnode.key,
      hooks: [],
      childInst: null,
      parentDom,
      afterNode: beforeNode || null,
      isSvg,
      depth,
      mounted: true,
    };
    const prevInst = currentInstance;
    const prevIdx = currentHookIndex;
    currentInstance = inst;
    currentHookIndex = 0;
    let rendered;
    try {
      rendered = inst.type(inst.props);
    } finally {
      currentInstance = prevInst;
      currentHookIndex = prevIdx;
    }
    inst.childInst = mountVNode(rendered, parentDom, beforeNode, isSvg, depth + 1);
    return inst;
  }

  // Host DOM / SVG element
  const nextIsSvg = isSvg || vnode.type === 'svg';
  const dom = nextIsSvg
    ? document.createElementNS(SVG_NS, vnode.type)
    : document.createElement(vnode.type);

  applyAllProps(dom, null, vnode.props, nextIsSvg);

  const children = [];
  const vChildren = vnode.props.children || [];
  for (let i = 0; i < vChildren.length; i++) {
    const childInst = mountVNode(vChildren[i], dom, null, nextIsSvg, depth + 1);
    if (childInst) children.push(childInst);
  }

  // Apply controlled form values after <option> children & min/max/step attrs exist
  syncFormValue(dom, vnode.props);

  parentDom.insertBefore(dom, beforeNode || null);

  if (vnode.props && vnode.props.ref) {
    setRefValue(vnode.props.ref, dom);
  }

  return {
    kind: 'host',
    type: vnode.type,
    props: vnode.props,
    key: vnode.key,
    dom,
    children,
    isSvg: nextIsSvg,
  };
}

function updateComponentInstance(inst) {
  const prevInst = currentInstance;
  const prevIdx = currentHookIndex;
  currentInstance = inst;
  currentHookIndex = 0;
  let rendered;
  try {
    rendered = inst.type(inst.props);
  } finally {
    currentInstance = prevInst;
    currentHookIndex = prevIdx;
  }

  const lastDom = getLastDom(inst.childInst);
  const afterNode = lastDom
    ? lastDom.nextSibling
    : inst.afterNode && inst.afterNode.parentNode === inst.parentDom
    ? inst.afterNode
    : null;
  inst.childInst = patchInstance(
    inst.childInst,
    rendered,
    inst.parentDom,
    afterNode,
    inst.isSvg,
    inst.depth + 1
  );
}

function patchInstance(oldInst, newVNode, parentDom, beforeNode, isSvg, depth) {
  if (newVNode === null || newVNode === undefined || typeof newVNode === 'boolean') {
    if (oldInst) unmountInstance(oldInst, true);
    return null;
  }

  if (typeof newVNode !== 'object' || newVNode.type === undefined) {
    newVNode = { type: TEXT_TYPE, props: { nodeValue: String(newVNode) }, key: undefined };
  }

  if (!oldInst) {
    return mountVNode(newVNode, parentDom, beforeNode, isSvg, depth);
  }

  if (oldInst.type !== newVNode.type || oldInst.key !== newVNode.key) {
    const insertBefore = getFirstDom(oldInst) || beforeNode;
    const mounted = mountVNode(newVNode, parentDom, insertBefore, isSvg, depth);
    unmountInstance(oldInst, true);
    return mounted;
  }

  // Same Text node
  if (oldInst.kind === 'text') {
    const nextText = newVNode.props.nodeValue;
    if (oldInst.props.nodeValue !== nextText) {
      oldInst.dom.nodeValue = nextText;
      oldInst.props = newVNode.props;
    }
    return oldInst;
  }

  // Same Fragment
  if (oldInst.kind === 'fragment') {
    oldInst.props = newVNode.props;
    oldInst.children = patchChildren(
      oldInst.children,
      newVNode.props.children || [],
      parentDom,
      beforeNode,
      isSvg,
      depth + 1
    );
    return oldInst;
  }

  // Same Function Component
  if (oldInst.kind === 'component') {
    oldInst.props = newVNode.props;
    oldInst.parentDom = parentDom;
    oldInst.afterNode = beforeNode || null;
    oldInst.isSvg = isSvg;
    oldInst.depth = depth;
    dirtyInstances.delete(oldInst);

    const prevInst = currentInstance;
    const prevIdx = currentHookIndex;
    currentInstance = oldInst;
    currentHookIndex = 0;
    let rendered;
    try {
      rendered = oldInst.type(oldInst.props);
    } finally {
      currentInstance = prevInst;
      currentHookIndex = prevIdx;
    }

    oldInst.childInst = patchInstance(
      oldInst.childInst,
      rendered,
      parentDom,
      beforeNode,
      isSvg,
      depth + 1
    );
    return oldInst;
  }

  // Same Host DOM / SVG Element
  const dom = oldInst.dom;
  const oldRef = oldInst.props && oldInst.props.ref;
  const newRef = newVNode.props && newVNode.props.ref;

  applyAllProps(dom, oldInst.props, newVNode.props, oldInst.isSvg);
  oldInst.props = newVNode.props;
  oldInst.children = patchChildren(
    oldInst.children,
    newVNode.props.children || [],
    dom,
    null,
    oldInst.isSvg,
    depth + 1
  );
  syncFormValue(dom, newVNode.props);

  if (oldRef !== newRef) {
    if (oldRef) setRefValue(oldRef, null);
    if (newRef) setRefValue(newRef, dom);
  }

  return oldInst;
}

function patchChildren(oldChildren, newVNodes, parentDom, tailBeforeNode, isSvg, depth) {
  const keyedOld = new Map();
  const unkeyedOld = [];

  for (let i = 0; i < oldChildren.length; i++) {
    const ch = oldChildren[i];
    if (ch && ch.key !== undefined) {
      keyedOld.set(ch.key, ch);
    } else if (ch) {
      unkeyedOld.push(ch);
    }
  }

  const usedOld = new Set();
  const nextChildren = new Array(newVNodes.length);
  let unkeyedCursor = 0;

  // Match old instances to new vnodes
  for (let i = 0; i < newVNodes.length; i++) {
    const vnode = newVNodes[i];
    let match = null;

    if (vnode && vnode.key !== undefined) {
      const candidate = keyedOld.get(vnode.key);
      if (candidate && candidate.type === vnode.type && !usedOld.has(candidate)) {
        match = candidate;
        usedOld.add(candidate);
      }
    } else {
      while (unkeyedCursor < unkeyedOld.length && usedOld.has(unkeyedOld[unkeyedCursor])) {
        unkeyedCursor++;
      }
      if (unkeyedCursor < unkeyedOld.length) {
        const candidate = unkeyedOld[unkeyedCursor++];
        if (candidate.type === vnode.type) {
          match = candidate;
          usedOld.add(candidate);
        }
      }
    }

    nextChildren[i] = { match, vnode };
  }

  // Unmount unused old instances first so DOM order stays tidy
  for (let i = 0; i < oldChildren.length; i++) {
    const ch = oldChildren[i];
    if (ch && !usedOld.has(ch)) {
      unmountInstance(ch, true);
    }
  }

  // Patch/mount right-to-left using nextSibling anchor so insertions & moves are O(n) exact!
  const result = [];
  let nextAnchor = tailBeforeNode || null;
  const finalized = new Array(nextChildren.length);

  for (let i = nextChildren.length - 1; i >= 0; i--) {
    const { match, vnode } = nextChildren[i];
    let inst;
    if (match) {
      inst = patchInstance(match, vnode, parentDom, nextAnchor, isSvg, depth);
      moveInstanceDom(inst, parentDom, nextAnchor);
    } else {
      inst = mountVNode(vnode, parentDom, nextAnchor, isSvg, depth);
    }
    finalized[i] = inst;
    const firstDom = getFirstDom(inst);
    if (firstDom) nextAnchor = firstDom;
  }

  for (let i = 0; i < finalized.length; i++) {
    if (finalized[i]) result.push(finalized[i]);
  }
  return result;
}

// ============================================================
// PUBLIC RENDER API
// ============================================================
const rootInstances = new WeakMap();

export function render(vnode, container) {
  const prev = rootInstances.get(container) || null;
  if (!prev) {
    container.textContent = '';
  }
  const next = patchInstance(prev, vnode, container, null, false, 0);
  rootInstances.set(container, next);
  flushEffects();
}

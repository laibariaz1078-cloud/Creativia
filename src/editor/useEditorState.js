import { useCallback, useReducer, useRef } from 'react';
import { uid, createFromTemplate } from '../templates';
const { canRedo, canUndo, reduceEditorState } = require('./editorState.cjs');

function patchElement(design, id, patch) {
  const index = design.elements.findIndex((element) => element.id === id);
  if (index < 0) return design;
  const elements = [...design.elements];
  elements[index] = { ...elements[index], ...patch };
  return { ...design, elements };
}

export function useEditorState() {
  const [, render] = useReducer((version) => version + 1, 0);
  const latest = useRef(null);

  const getCurrentDesign = useCallback(() => latest.current?.present || null, []);
  const send = useCallback((action) => {
    const next = reduceEditorState(latest.current, action);
    if (next !== latest.current) {
      latest.current = next;
      render();
    }
    return latest.current;
  }, [render]);

  const init = useCallback((design) => send({ type: 'init', design }), [send]);
  const commit = useCallback((update) => send({ type: 'commit', update }), [send]);
  const live = useCallback((id, patch) => send({
    type: 'live',
    update: (design) => patchElement(design, id, patch),
  }), [send]);
  const begin = useCallback(() => send({ type: 'begin' }), [send]);
  const end = useCallback(() => send({ type: 'end' }), [send]);
  const undo = useCallback(() => send({ type: 'undo' }), [send]);
  const redo = useCallback(() => send({ type: 'redo' }), [send]);

  const patchEl = useCallback((id, patch) => commit((design) => patchElement(design, id, patch)), [commit]);
  const addElement = useCallback((element) => commit((design) => ({
    ...design,
    elements: [...design.elements, element],
  })), [commit]);
  const removeElement = useCallback((id) => commit((design) => ({
    ...design,
    elements: design.elements.filter((element) => element.id !== id),
  })), [commit]);
  const duplicate = useCallback((id) => {
    const newId = 'e' + uid();
    commit((design) => {
      const element = design.elements.find((item) => item.id === id);
      return element
        ? { ...design, elements: [...design.elements, { ...element, id: newId, x: element.x + 14, y: element.y + 14 }] }
        : design;
    });
    return newId;
  }, [commit]);
  const reorder = useCallback((id, mode) => commit((design) => {
    const elements = [...design.elements];
    const index = elements.findIndex((element) => element.id === id);
    if (index < 0) return design;
    const [element] = elements.splice(index, 1);
    const destination = mode === 'front'
      ? elements.length
      : mode === 'back'
        ? 0
        : mode === 'up'
          ? Math.min(elements.length, index + 1)
          : Math.max(0, index - 1);
    elements.splice(destination, 0, element);
    return { ...design, elements };
  }), [commit]);
  const patchDesign = useCallback((patch) => commit((design) => ({ ...design, ...patch })), [commit]);
  const patchBackground = useCallback((patch) => commit((design) => ({
    ...design,
    background: { ...design.background, ...patch },
  })), [commit]);
  const setThemeColor = useCallback((key, color) => commit((design) => {
    const palette = design.palette || {};
    const background = design.background || {};
    const old = palette[key];
    const matchesOldColor = (value) => typeof old === 'string'
      && typeof value === 'string'
      && value.toLowerCase() === old.toLowerCase();
    return {
      ...design,
      palette: { ...palette, [key]: color },
      background: matchesOldColor(background.color)
        ? { ...background, color }
        : background,
      elements: design.elements.map((element) => ({
        ...element,
        color: matchesOldColor(element.color) ? color : element.color,
        bg: matchesOldColor(element.bg) ? color : element.bg,
        borderColor: matchesOldColor(element.borderColor) ? color : element.borderColor,
      })),
    };
  }), [commit]);
  const resetToTemplate = useCallback(() => {
    const design = latest.current?.present;
    if (!design) return;
    const template = createFromTemplate(design.templateId);
    commit((current) => ({
      ...current,
      ...template,
      id: current.id,
      name: current.name,
      createdAt: current.createdAt,
    }));
  }, [commit]);

  const state = latest.current;
  return {
    h: state,
    design: state?.present || null,
    getCurrentDesign,
    canUndo: canUndo(state),
    canRedo: canRedo(state),
    init,
    patchEl,
    live,
    begin,
    end,
    undo,
    redo,
    addElement,
    removeElement,
    duplicate,
    reorder,
    patchDesign,
    patchBackground,
    setThemeColor,
    resetToTemplate,
  };
}

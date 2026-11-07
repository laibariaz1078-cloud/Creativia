const MAX_HISTORY = 50;

function boundedHistory(history, state) {
  return [...history, state].slice(-MAX_HISTORY);
}

function boundedFuture(future, state) {
  return [state, ...future].slice(0, MAX_HISTORY);
}

function reduceEditorState(state, action) {
  if (action.type === 'init') {
    return { past: [], present: action.design, future: [], transaction: null };
  }
  if (!state || !state.present) return state;

  if (action.type === 'begin') {
    return state.transaction ? state : { ...state, transaction: { present: state.present } };
  }

  if (action.type === 'live') {
    const present = action.update(state.present);
    if (present === state.present) return state;
    return {
      ...state,
      present,
      transaction: state.transaction || { present: state.present },
    };
  }

  if (action.type === 'end') {
    if (!state.transaction) return state;
    const { present: baseline } = state.transaction;
    return state.present === baseline
      ? { ...state, transaction: null }
      : {
        past: boundedHistory(state.past, baseline),
        present: state.present,
        future: [],
        transaction: null,
      };
  }

  if (action.type === 'commit') {
    const present = action.update(state.present);
    if (present === state.present) return state;
    let past = state.past;
    if (state.transaction && state.transaction.present !== state.present) {
      past = boundedHistory(past, state.transaction.present);
    }
    return {
      past: boundedHistory(past, state.present),
      present,
      future: [],
      transaction: null,
    };
  }

  if (action.type === 'undo') {
    if (state.transaction && state.present !== state.transaction.present) {
      return {
        ...state,
        present: state.transaction.present,
        future: boundedFuture(state.future, state.present),
        transaction: null,
      };
    }
    if (state.past.length === 0) {
      return state.transaction ? { ...state, transaction: null } : state;
    }
    return {
      past: state.past.slice(0, -1),
      present: state.past[state.past.length - 1],
      future: boundedFuture(state.future, state.present),
      transaction: null,
    };
  }

  if (action.type === 'redo') {
    if (state.transaction && state.present !== state.transaction.present) {
      return {
        past: boundedHistory(state.past, state.transaction.present),
        present: state.present,
        future: [],
        transaction: null,
      };
    }
    if (state.future.length === 0) {
      return state.transaction ? { ...state, transaction: null } : state;
    }
    return {
      past: boundedHistory(state.past, state.present),
      present: state.future[0],
      future: state.future.slice(1),
      transaction: null,
    };
  }

  return state;
}

function canUndo(state) {
  return !!state && (state.past.length > 0
    || (!!state.transaction && state.present !== state.transaction.present));
}

function canRedo(state) {
  return !!state && state.future.length > 0 && !state.transaction;
}

module.exports = { MAX_HISTORY, canRedo, canUndo, reduceEditorState };

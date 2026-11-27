function subscribeToAppResume(AppState, onResume) {
  let previousState = AppState.currentState;
  return AppState.addEventListener('change', (nextState) => {
    const resumed = previousState !== 'active' && nextState === 'active';
    previousState = nextState;
    if (resumed) onResume();
  });
}

module.exports = { subscribeToAppResume };

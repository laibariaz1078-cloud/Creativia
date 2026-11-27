const assert = require('node:assert/strict');
const { test } = require('node:test');
const { subscribeToAppResume } = require('./subscriptionRefresh.cjs');

test('subscription refresh is triggered only when the app returns to the foreground', () => {
  let listener;
  let refreshes = 0;
  const appState = {
    currentState: 'active',
    addEventListener(event, callback) {
      assert.equal(event, 'change');
      listener = callback;
      return { remove() {} };
    },
  };
  const subscription = subscribeToAppResume(appState, () => { refreshes += 1; });

  listener('background');
  listener('active');
  listener('active');
  listener('inactive');
  listener('active');

  assert.equal(refreshes, 2);
  subscription.remove();
});

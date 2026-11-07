const MAX_QUEUED_TOASTS = 20;

function enqueueToast(queue, toast) {
  return [...queue, toast].slice(-MAX_QUEUED_TOASTS);
}

function removeToast(queue, id) {
  return queue.filter((toast) => toast.id !== id);
}

module.exports = { enqueueToast, removeToast };

function supportErrorMessage(error) {
  if (error.code === 'API_URL_NOT_CONFIGURED') {
    return 'Support messaging is unavailable because this app build has no API address. You can still use the FAQ and How to Use guide.';
  }
  if (error.code === 'NETWORK_ERROR') {
    return 'Could not reach the support service. Check your connection and try again, or use the FAQ and How to Use guide.';
  }
  return error.message || 'The support request failed. Please try again later.';
}

module.exports = { supportErrorMessage };

function getTextInputValue(element) {
  const value = element?.text;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

module.exports = { getTextInputValue };

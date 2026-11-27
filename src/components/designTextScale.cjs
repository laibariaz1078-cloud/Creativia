function scaleTextElement(element, scale) {
  return {
    ...element,
    x: element.x * scale,
    y: element.y * scale,
    w: element.w * scale,
    h: element.h * scale,
    fontSize: element.fontSize * scale,
    lineHeight: element.lineHeight === undefined ? undefined : element.lineHeight * scale,
  };
}

module.exports = { scaleTextElement };

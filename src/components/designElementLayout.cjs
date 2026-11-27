function getScaledElementFrame(element, scale) {
  return {
    left: element.x * scale,
    top: element.y * scale,
    width: element.w * scale,
    height: element.h * scale,
    opacity: element.opacity,
    transform: [{ rotate: (element.rotation || 0) + 'deg' }],
    transformOrigin: 'center',
  };
}

module.exports = { getScaledElementFrame };

function rotatePoint({ x, y }, width, height, rotation) {
  if (rotation === 90) return { x: height - y, y: x };
  if (rotation === 180) return { x: width - x, y: height - y };
  if (rotation === 270) return { x: y, y: width - x };
  return { x, y };
}

export function rotateFormulaBox(box, width, height, rotation) {
  const first = rotatePoint({ x: box.left, y: box.top }, width, height, rotation);
  const last = rotatePoint({ x: box.right, y: box.bottom }, width, height, rotation);
  return { ...box, left: Math.min(first.x, last.x), right: Math.max(first.x, last.x),
    top: Math.min(first.y, last.y), bottom: Math.max(first.y, last.y) };
}

export function uprightFormulaLayout(layout) {
  const [page, ...annotations] = layout.textAnnotations;
  const groups = new Map();
  for (const word of annotations) {
    const [first, second] = word.boundingPoly?.vertices || [];
    if (!first || !second || Math.hypot(second.x - first.x, second.y - first.y) < 8) continue;
    const angle = Math.atan2(second.y - first.y, second.x - first.x) * 180 / Math.PI;
    const quarter = Math.round(angle / 90);
    if (Math.abs(angle - quarter * 90) > 16) continue;
    const rotation = (360 - quarter * 90) % 360;
    if (!groups.has(rotation)) groups.set(rotation, []);
    groups.get(rotation).push(word);
  }
  const [rotation, words] = [...groups].sort((a, b) => b[1].length - a[1].length)[0] || [];
  if (!rotation || words.length < 5 || words.length < annotations.length * 0.75) return { layout, rotation: 0 };
  const { width, height } = layout;
  const sideways = rotation !== 180;
  return { rotation, layout: { ...layout, width: sideways ? height : width, height: sideways ? width : height,
    textAnnotations: [page, ...words.map(word => ({
      ...word, boundingPoly: { vertices: word.boundingPoly.vertices.map(point => rotatePoint(point, width, height, rotation)) }
    }))] } };
}

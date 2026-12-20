import assert from 'node:assert/strict';

export const luminance = (color) => {
  const parts = color
    .match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  assert.ok(parts?.length === 3, 'unsupported computed color: ' + color);
  const rgb = parts.map((value) => {
    const n = value / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
};

/** Resolve translucent CSS backgrounds against the ancestors of the actual text. */
export const readableText = async (locator, label) => {
  const colors = await locator.evaluate((node) => {
    const context = document.createElement('canvas').getContext('2d');
    const rgba = (color) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const composite = (foreground, background) =>
      foreground
        .slice(0, 3)
        .map(
          (value, index) =>
            (value * foreground[3]) / 255 + background[index] * (1 - foreground[3] / 255),
        );
    const layers = [];
    for (let parent = node; parent; parent = parent.parentElement) layers.unshift(parent);
    const background = layers.reduce(
      (current, layer) => composite(rgba(getComputedStyle(layer).backgroundColor), current),
      [255, 255, 255],
    );
    const color = getComputedStyle(node).color;
    return { color, foreground: composite(rgba(color), background), background };
  });
  const foreground = luminance('rgb(' + colors.foreground.join(',') + ')'),
    background = luminance('rgb(' + colors.background.join(',') + ')');
  const contrast =
    (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  assert.ok(
    contrast >= 4.5,
    label + ' text contrast: ' + contrast.toFixed(2) + ' ' + JSON.stringify(colors),
  );
  return {
    color: colors.color,
    background: colors.background,
    contrast: Number(contrast.toFixed(2)),
  };
};

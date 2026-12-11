/**
 * @param {string} color
 * @returns {{ color: string, alpha: number }}
 */
let find_and_replace_alpha = (color) => {
  let match = null;
  if (
    (match = color
      .replace(/ /g, "")
      .match(/^(rgba?\([^,]+,[^,]+,[^,]+,)([^,]+)(\))$/))
  ) {
    let [fullmatch, before, transparency, after] = match;
    let alpha = Number(transparency);
    if (!Number.isNaN(alpha)) {
      return {
        color: `${before}1${after}`,
        alpha: alpha,
      };
    } else {
      return { color, alpha: 1 };
    }
  } else if (
    (match = color
      .replace(/ /g, "")
      .match(/^(#[0-9a-f]{6})([0-9a-f]{2})$|^(#[0-9a-f]{3})([0-9a-f])$/i))
  ) {
    let [fullmatch, before_long, transparency_long, before_short, short] =
      match;
    let before = before_long ?? before_short;
    let transparency = transparency_long ?? `${short}${short}`;
    let alpha = Number(`0x${transparency}`) / 255;
    if (!Number.isNaN(alpha)) {
      return {
        color: `${before}`,
        alpha: alpha,
      };
    } else {
      return { color, alpha: 1 };
    }
  } else {
    return { color, alpha: 1 };
  }
};

/** @type {Map<string, Promise<ImageData>>} */
let color_icon_cache = new Map();

/**
 * Colorize an image with the use of a canvas
 * @param {string} url
 * @param {string} color
 * @returns {Promise<ImageData>}
 */
export let tint_image = async (url, color) => {
  let identifier = `${url}@${color}`;
  if (color_icon_cache.has(identifier)) {
    return color_icon_cache.get(identifier);
  } else {
    let icon = _color_icon(url, color);
    color_icon_cache.set(identifier, icon);
    // Don't keep a failed attempt cached, so the next call tries again
    icon.catch(() => {
      if (color_icon_cache.get(identifier) === icon) {
        color_icon_cache.delete(identifier);
      }
    });
    return await icon;
  }
};

/**
 * @param {string} url
 * @param {string} _color
 */
let _color_icon = async (url, _color) => {
  let { color, alpha } = find_and_replace_alpha(_color);

  const blob = await fetch(url).then((r) => r.blob());
  const fg = await createImageBitmap(blob);

  let canvas = new OffscreenCanvas(fg.width, fg.height);

  // Initaliase a 2-dimensional drawing context
  let ctx = canvas.getContext("2d");
  let width = ctx.canvas.width;
  let height = ctx.canvas.height;

  // create offscreen buffer,
  let buffer = new OffscreenCanvas(fg.width, fg.height);

  let bx = buffer.getContext("2d");
  // fill offscreen buffer with the tint color
  bx.fillStyle = color;
  bx.fillRect(0, 0, buffer.width, buffer.height);
  // destination atop makes a result with an alpha channel identical to fg, but with all pixels retaining their original color *as far as I can tell*
  bx.globalCompositeOperation = "destination-atop";
  bx.drawImage(fg, 0, 0);

  // to tint the image, draw it first
  ctx.drawImage(fg, 0, 0);
  ctx.drawImage(buffer, 0, 0);

  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(canvas, 0, 0, width, height);
  ctx.globalAlpha = 1.0;

  return ctx.getImageData(0, 0, width, height);
};

export const REGION_SCRIPT = `
function load(src) {
  return new Promise(function (resolve, reject) {
    var img = new Image()
    img.onload = function () {
      var canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      var ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      resolve({ data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height })
    }
    img.onerror = reject
    img.src = src
  })
}
function region(page, fx, fy) {
  var data = page.data, w = page.w, h = page.h
  var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)) }
  var dark = function (x, y) { var i = (y * w + x) * 4; return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 < 170 }
  var cx = clamp(Math.round(fx * w), 0, w - 1), cy = clamp(Math.round(fy * h), 0, h - 1)
  if (dark(cx, cy)) {
    var found = false
    for (var r = 1; r <= 4 && !found; r++) {
      var near = [[r, 0], [-r, 0], [0, r], [0, -r]]
      for (var n = 0; n < near.length; n++) {
        var nx = cx + near[n][0], ny = cy + near[n][1]
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !dark(nx, ny)) { cx = nx; cy = ny; found = true; break }
      }
    }
    if (!found) return null
  }
  var y0 = clamp(cy - 2, 0, h - 1), y1 = clamp(cy + 2, 0, h - 1)
  var column = function (x) { for (var y = y0; y <= y1; y++) if (dark(x, y)) return false; return true }
  var left = cx, right = cx
  while (left > 0 && column(left - 1)) left--
  while (right < w - 1 && column(right + 1)) right++
  if (right - left > w * 0.85) return null
  var row = function (y) { for (var x = left; x <= right; x++) if (dark(x, y)) return false; return true }
  var top = y0, bottom = y1, max = Math.round(h * 0.4)
  while (top > 0 && bottom - top < max && row(top - 1)) top--
  while (bottom < h - 1 && bottom - top < max && row(bottom + 1)) bottom++
  var x = left + 2, wide = right - left - 3, y = top + 2, tall = bottom - top - 3
  if (wide < w * 0.02) return null
  var least = Math.round(h * 0.014)
  if (tall < least) { y = clamp(cy - Math.round(least / 2), 0, h - least); tall = least }
  return { x: x / w, y: y / h, w: wide / w, h: tall / h }
}
`

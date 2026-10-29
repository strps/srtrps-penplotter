/** Client for the svg2gcode API (`cd svg2gcode && cargo run`). */

export const CONVERTER_URL: string =
  import.meta.env.VITE_CONVERTER_URL ?? 'http://localhost:3005/api/convert'

/** POST an SVG and return the G-code. Extra params are sent as form fields
 *  (tolerance, feedrate, pen_down, pen_up, reference_point). */
export async function sendToConverter(
  svg: string,
  filename: string,
  params: Record<string, string | number | boolean> = {},
  url = CONVERTER_URL,
): Promise<string> {
  const form = new FormData()
  for (const [key, value] of Object.entries(params)) form.append(key, String(value))
  form.append('file', new Blob([svg], { type: 'image/svg+xml' }), filename)

  const res = await fetch(url, { method: 'POST', body: form })
  const text = await res.text()
  // the API reports failures as plain-text bodies
  if (!res.ok || text.startsWith('❌') || text === 'No file uploaded') throw new Error(text || res.statusText)
  return text
}

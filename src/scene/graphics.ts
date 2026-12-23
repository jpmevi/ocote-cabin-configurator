/** Off while developing, because `npm run stills` takes its pictures at full quality on any machine. */
export const ADAPTS = process.env.NODE_ENV === 'production';

/** True when the browser draws 3D with the processor instead of a graphics card. It works, but slowly. */
export function isSoftware(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  if (!ADAPTS) return false;
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(names?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)));
}

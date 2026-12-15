export interface GLLike {
  readonly drawingBufferWidth: number;
  readonly drawingBufferHeight: number;
}

/**
 * three.js expects a DOM canvas. expo-gl has none (and React Native has no `document`),
 * so hand three a minimal stand-in that wraps the GL context.
 */
export function createGLCanvas<T extends GLLike>(gl: T): HTMLCanvasElement {
  const fake = {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    clientWidth: gl.drawingBufferWidth,
    clientHeight: gl.drawingBufferHeight,
    style: {},
    addEventListener: (): void => undefined,
    removeEventListener: (): void => undefined,
    getContext: (): T => gl,
  };
  return fake as unknown as HTMLCanvasElement;
}

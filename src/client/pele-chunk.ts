/**
 * Package-local lazy chunk (`client.pele.js`).
 *
 * Bundled separately by `scripts/build.mts` and loaded on first diagram render
 * through `require.async('./client.pele.js')`, keeping startup overhead near zero.
 */

export { detectType, mount, render, supports } from 'pele'
export type {
  MountOptions,
  PeleErrorCode,
  RenderOptions,
  RenderResult,
  Zoom,
  ZoomOptions,
} from 'pele'

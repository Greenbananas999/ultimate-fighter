/** The library's own types leave this part of it out. Only what thin.ts uses. */
declare module "three/addons/libs/meshopt_simplifier.module.js" {
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    compactMesh(indices: Uint32Array): [Uint32Array, number];
    simplifyWithAttributes(indices: Uint32Array, points: Float32Array, pointStride: number, attributes: Float32Array, attributeStride: number, weights: number[], lock: Uint8Array | null, targetCount: number, targetError: number, flags?: "ErrorAbsolute"[]): [Uint32Array, number];
  };
}

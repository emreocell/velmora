export interface Relief { n: number; d: Float32Array }
export interface BuiltWorld { fine: Relief; outer: Relief; roads: { id: string; pts: number[][] }[]; bridges: { id: string }[]; seed: number }
export function buildWorld(seed: number, size?: { macro?: number; fine?: number }): BuiltWorld;

import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'

/**
 * Ink mode (?ink): redraws the lit room as a two-colour print, like a pen sketch on paper.
 *
 *   lines  — creases and silhouettes, found from the depth buffer alone
 *   shade  — the baked light's brightness as halftone dots (lighter = smaller dots)
 *
 * Depth trick: for a flat surface, the depth buffer value is affine in screen space, so its second
 * difference is ~0 on any plane and spikes only where surfaces fold (creases) or jump (silhouettes).
 * That gives clean lines without a separate normal pass.
 */
const fragment = /* glsl */ `
uniform vec3 paper;
uniform vec3 ink;
uniform vec3 lineInk;
uniform float lineWidth;   // px
uniform float dotSize;     // px, halftone cell
uniform float crease;      // edge threshold
uniform float lift;        // brightness that counts as fully lit paper
uniform float shade;       // brightness at/below which dots fill their cell

float inv(const in vec2 uv) {
  // 1 / distance: affine across planes, like raw perspective depth but on a sane scale
  return 1.0 / max(-getViewZ(readDepth(uv)), 1e-4);
}

float edgeAt(const in vec2 uv, const in float c) {
  vec2 o = texelSize * lineWidth;
  float l = inv(uv - vec2(o.x, 0.0)), r = inv(uv + vec2(o.x, 0.0));
  float d = inv(uv - vec2(0.0, o.y)), u = inv(uv + vec2(0.0, o.y));
  float a = inv(uv - o), b = inv(uv + o);
  float e = inv(uv + vec2(o.x, -o.y)), f = inv(uv + vec2(-o.x, o.y));
  float s = abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c) + 0.5 * (abs(a + b - 2.0 * c) + abs(e + f - 2.0 * c));
  return s / c;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (depth >= 0.9999) {
    // nothing drawn here (backdrop): plain paper, or see-through on the welcome page
    outputColor = vec4(paper, inputColor.a);
    // still outline the room's silhouette against the backdrop
    float n = 0.0;
    vec2 o = texelSize * lineWidth;
    n += step(readDepth(uv + vec2(o.x, 0.0)), 0.9999);
    n += step(readDepth(uv - vec2(o.x, 0.0)), 0.9999);
    n += step(readDepth(uv + vec2(0.0, o.y)), 0.9999);
    n += step(readDepth(uv - vec2(0.0, o.y)), 0.9999);
    if (n > 0.0) outputColor = vec4(lineInk, max(inputColor.a, 1.0));
    return;
  }

  // ---- shade: halftone dots on a 45° grid ----
  float lum = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float dark = 1.0 - smoothstep(shade, lift, lum);
  vec2 px = uv * resolution;
  const float k = 0.70710678;
  vec2 g = mat2(k, -k, k, k) * px / dotSize;
  vec2 cell = fract(g) - 0.5;
  // radius 0.71 covers the whole cell; sqrt keeps the inked area proportional to darkness
  float radius = 0.72 * sqrt(dark);
  float aa = 1.0 / dotSize;
  float dotMask = 1.0 - smoothstep(radius - aa, radius + aa, length(cell));
  dotMask *= step(0.02, dark);
  vec3 col = mix(paper, ink, dotMask);

  // ---- lines ----
  float c = inv(uv);
  float e = edgeAt(uv, c);
  float line = smoothstep(crease, crease * 2.5, e);
  // a line takes the opposite ink of what it crosses, so it shows on paper and on solid shadow alike
  col = mix(col, mix(lineInk, paper, dotMask), line);

  outputColor = vec4(col, max(inputColor.a, 1.0));
}
`

export type InkColors = { paper: string; ink: string; line: string }

export class InkEffect extends Effect {
  constructor() {
    super('InkEffect', fragment, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ['paper', new THREE.Uniform(new THREE.Color('#ffffff'))],
        ['ink', new THREE.Uniform(new THREE.Color('#3034b8'))],
        ['lineInk', new THREE.Uniform(new THREE.Color('#16185e'))],
        ['lineWidth', new THREE.Uniform(1)],
        ['dotSize', new THREE.Uniform(5)],
        ['crease', new THREE.Uniform(0.02)],
        ['lift', new THREE.Uniform(0.9)],
        ['shade', new THREE.Uniform(0.15)],
      ]),
    })
  }

  set(o: { colors: InkColors; dpr: number; lift: number; shade: number; crease?: number }) {
    const u = this.uniforms
    ;(u.get('paper')!.value as THREE.Color).set(o.colors.paper)
    ;(u.get('ink')!.value as THREE.Color).set(o.colors.ink)
    ;(u.get('lineInk')!.value as THREE.Color).set(o.colors.line)
    u.get('lineWidth')!.value = Math.max(1, o.dpr)
    u.get('dotSize')!.value = 4.5 * o.dpr
    u.get('lift')!.value = o.lift
    u.get('shade')!.value = o.shade
    if (o.crease !== undefined) u.get('crease')!.value = o.crease
  }
}

import type { PaletteEntry } from '@poposafari/types';

export const PALETTE_SWAP_PIPELINE_KEY = 'PaletteSwapPipeline';
export const PALETTE_NONE = 255;

const VEC4_PER_PALETTE = 3;
const FIXED_VERTEX_UNIFORM_VECTORS = 5;

const RAMP_A = ['#FF80FF', '#E040E0', '#A020A0', '#601060'];
const RAMP_B = ['#80FFFF', '#40E0E0', '#20A0A0', '#106060'];

const vertShader = `
#define SHADER_NAME POPO_PALETTE_SWAP_VS

precision highp float;

uniform mat4 uProjectionMatrix;
uniform vec2 uResolution;
uniform vec4 uPalette[%palvec4%];

attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;

varying vec2 outTexCoord;
varying float outTexId;
varying vec4 outMeta;
varying vec4 outA0;
varying vec4 outA1;
varying vec4 outA2;
varying vec4 outB0;
varying vec4 outB1;
varying vec4 outB2;

void main ()
{
    gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);

    outTexCoord = inTexCoord;
    outTexId = inTexId;

    float count = %palcount%.0;
    float a = floor(inTint.z * 255.0 + 0.5);
    float b = floor(inTint.y * 255.0 + 0.5);
    int ia = int(min(a, count - 1.0)) * 3;
    int ib = int(min(b, count - 1.0)) * 3;

    outA0 = uPalette[ia];
    outA1 = uPalette[ia + 1];
    outA2 = uPalette[ia + 2];
    outB0 = uPalette[ib];
    outB1 = uPalette[ib + 1];
    outB2 = uPalette[ib + 2];

    outMeta = vec4(inTint.w, a < count ? 1.0 : 0.0, b < count ? 1.0 : 0.0, 0.0);
}
`;

const fragShader = `
#define SHADER_NAME POPO_PALETTE_SWAP_FS

#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uMainSampler[%count%];

varying vec2 outTexCoord;
varying float outTexId;
varying vec4 outMeta;
varying vec4 outA0;
varying vec4 outA1;
varying vec4 outA2;
varying vec4 outB0;
varying vec4 outB1;
varying vec4 outB2;

const vec3 A1 = %A1%;
const vec3 A2 = %A2%;
const vec3 A3 = %A3%;
const vec3 A4 = %A4%;
const vec3 B1 = %B1%;
const vec3 B2 = %B2%;
const vec3 B3 = %B3%;
const vec3 B4 = %B4%;

bool near(vec3 c, vec3 k)
{
    vec3 d = abs(c - k);
    return max(d.r, max(d.g, d.b)) < 0.02;
}

void main ()
{
    vec4 texture;

    %forloop%

    if (texture.a <= 0.0)
    {
        gl_FragColor = vec4(0.0);
        return;
    }

    vec3 src = texture.rgb / texture.a;
    vec3 c = src;

    if (outMeta.y > 0.5 && near(src, A1)) c = outA0.rgb;
    else if (outMeta.y > 0.5 && near(src, A2)) c = vec3(outA0.a, outA1.rg);
    else if (outMeta.y > 0.5 && near(src, A3)) c = vec3(outA1.ba, outA2.r);
    else if (outMeta.y > 0.5 && near(src, A4)) c = outA2.gba;
    else if (outMeta.z > 0.5 && near(src, B1)) c = outB0.rgb;
    else if (outMeta.z > 0.5 && near(src, B2)) c = vec3(outB0.a, outB1.rg);
    else if (outMeta.z > 0.5 && near(src, B3)) c = vec3(outB1.ba, outB2.r);
    else if (outMeta.z > 0.5 && near(src, B4)) c = outB2.gba;

    float alpha = texture.a * outMeta.x;
    gl_FragColor = vec4(c * alpha, alpha);
}
`;

export function hexToRgb01(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function glslVec3(hex: string): string {
  return `vec3(${hexToRgb01(hex)
    .map((v) => v.toFixed(6))
    .join(', ')})`;
}

export function packPalettes(entries: PaletteEntry[]): Float32Array {
  const out = new Float32Array(Math.max(entries.length, 1) * VEC4_PER_PALETTE * 4);
  entries.forEach((entry, i) => {
    const flat = entry.colors.flatMap((hex) => hexToRgb01(hex));
    out.set(flat, i * VEC4_PER_PALETTE * 4);
  });
  return out;
}

function toByte(index: number | null): number {
  if (index === null) return PALETTE_NONE;
  return Math.min(Math.max(Math.trunc(index), 0), 255);
}

export function encodePaletteTint(indexA: number | null, indexB: number | null): number {
  return toByte(indexA) * 0x10000 + toByte(indexB) * 0x100;
}

function buildFragShader(): string {
  const withA = RAMP_A.reduce(
    (src, hex, i) => src.replace(`%A${i + 1}%`, glslVec3(hex)),
    fragShader,
  );
  return RAMP_B.reduce((src, hex, i) => src.replace(`%B${i + 1}%`, glslVec3(hex)), withA);
}

function buildVertShader(paletteCount: number): string {
  const count = Math.max(paletteCount, 1);
  return vertShader
    .replace('%palvec4%', String(count * VEC4_PER_PALETTE))
    .replace('%palcount%', String(count));
}

export class PaletteSwapPipeline extends Phaser.Renderer.WebGL.Pipelines.MultiPipeline {
  private readonly paletteData: Float32Array;

  constructor(game: Phaser.Game, palettes: PaletteEntry[]) {
    super({
      game,
      name: PALETTE_SWAP_PIPELINE_KEY,
      vertShader: buildVertShader(palettes.length),
      fragShader: buildFragShader(),
    });
    this.paletteData = packPalettes(palettes);
  }

  boot(): void {
    super.boot();
    this.set4fv('uPalette', this.paletteData);
  }
}

export function registerPaletteSwapPipeline(scene: Phaser.Scene, palettes: PaletteEntry[]): void {
  const renderer = scene.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (renderer.pipelines.has(PALETTE_SWAP_PIPELINE_KEY)) return;

  if (palettes.length >= PALETTE_NONE) {
    throw new Error(`[PaletteSwap] palette count ${palettes.length} must be below ${PALETTE_NONE}`);
  }

  const { gl } = renderer;
  const needed = Math.max(palettes.length, 1) * VEC4_PER_PALETTE + FIXED_VERTEX_UNIFORM_VECTORS;
  const max = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) as number;
  if (needed > max) {
    throw new Error(`[PaletteSwap] needs ${needed} vertex uniform vectors, device has ${max}`);
  }

  renderer.pipelines.add(PALETTE_SWAP_PIPELINE_KEY, new PaletteSwapPipeline(scene.game, palettes));
}

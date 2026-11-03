import { useEffect, useMemo, useState } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { useReducedMotion } from "@/hooks/use-reduced-motion"
import { introSnapshotRef, markLogoSceneReady } from "./logo-intro-context"
import { logoLayoutRef } from "./logo-layout-context"
import { LOGO_TEXTURE_SIZE } from "./logo-geometry-constants"

const LOGO_MASK_URL = "/logo-mask.webp"
const LOGO_MASK_MOBILE_URL = "/logo-mask-mobile.webp"

function introSmoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function createFallbackLogoMask() {
  const data = new Uint8Array([255, 255, 255, 255])
  const texture = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat)
  texture.colorSpace = THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

function configureLogoMask(texture: THREE.Texture, gl: THREE.WebGLRenderer) {
  texture.colorSpace = THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy())
  texture.needsUpdate = true
}

/** Grainient palette used inside the Blueprint logo letters. */
const BRAND_COLOR1 = new THREE.Color("#54daf5")
const BRAND_COLOR2 = new THREE.Color("#9a8cf3")
const BRAND_COLOR3 = new THREE.Color("#f0a3d6")

const VERTEX_SHADER = /* glsl */ `
varying vec2 vLogoUv;
varying vec3 vViewNormal;

void main() {
  vLogoUv = uv;
  vViewNormal = normalize(normalMatrix * normal);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`

/**
 * Grainient-style gradient (react-bits) adapted for logo letter UVs.
 * Logo mask alpha is used only for the white rim.
 */
const FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uLogoMask;
uniform vec2 uLogoTextureSize;
uniform float iTime;
uniform float uMotion;

uniform float uTimeSpeed;
uniform float uColorBalance;
uniform float uWarpStrength;
uniform float uWarpFrequency;
uniform float uWarpSpeed;
uniform float uWarpAmplitude;
uniform float uBlendAngle;
uniform float uBlendSoftness;
uniform float uRotationAmount;
uniform float uNoiseScale;
uniform float uGrainAmount;
uniform float uGrainScale;
uniform float uGrainAnimated;
uniform float uContrast;
uniform float uGamma;
uniform float uSaturation;
uniform vec2 uCenterOffset;
uniform float uZoom;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uGradientMix;
uniform float uRimMix;
uniform float uWhiteMix;
uniform float uBlackMix;
varying vec2 vLogoUv;
varying vec3 vViewNormal;

#define S(a,b,t) smoothstep(a,b,t)

mat2 Rot(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(2127.1, 81.17)), dot(p, vec2(1269.5, 283.37)));
  return fract(sin(p) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float n = mix(
    mix(
      dot(-1.0 + 2.0 * hash(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
      dot(-1.0 + 2.0 * hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)),
      u.x
    ),
    mix(
      dot(-1.0 + 2.0 * hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
      dot(-1.0 + 2.0 * hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)),
      u.x
    ),
    u.y
  );
  return 0.5 + 0.5 * n;
}

vec3 grainientColor(vec2 uv, float time) {
  float t = time * uTimeSpeed;
  float ratio = uLogoTextureSize.x / max(uLogoTextureSize.y, 1.0);
  vec2 tuv = uv - 0.5 + uCenterOffset;
  tuv /= max(uZoom, 0.001);

  float degree = noise(vec2(t * 0.1, tuv.x * tuv.y) * uNoiseScale);
  tuv.y *= 1.0 / ratio;
  tuv *= Rot(radians((degree - 0.5) * uRotationAmount + 180.0));
  tuv.y *= ratio;

  float frequency = uWarpFrequency;
  float ws = max(uWarpStrength, 0.001);
  float amplitude = uWarpAmplitude / ws;
  float warpTime = t * uWarpSpeed;
  tuv.x += sin(tuv.y * frequency + warpTime) / amplitude;
  tuv.y += sin(tuv.x * (frequency * 1.5) + warpTime) / (amplitude * 0.5);

  vec3 colLav = uColor1;
  vec3 colOrg = uColor2;
  vec3 colDark = uColor3;
  float b = uColorBalance;
  float s = max(uBlendSoftness, 0.0);
  mat2 blendRot = Rot(radians(uBlendAngle));
  float blendX = (tuv * blendRot).x;
  float edge0 = -0.3 - b - s;
  float edge1 = 0.2 - b + s;
  float v0 = 0.5 - b + s;
  float v1 = -0.3 - b - s;
  vec3 layer1 = mix(colDark, colOrg, S(edge0, edge1, blendX));
  vec3 layer2 = mix(colOrg, colLav, S(edge0, edge1, blendX));
  vec3 col = mix(layer1, layer2, S(v0, v1, tuv.y));

#ifndef LITE_LOGO
  vec2 grainUv = uv * max(uGrainScale, 0.001);
  grainUv += vec2(time * 0.025 * uGrainAnimated);
  float grain = fract(sin(dot(grainUv, vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * uGrainAmount;
#endif

  col = (col - 0.5) * uContrast + 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);
  col = pow(max(col, 0.0), vec3(1.0 / max(uGamma, 0.001)));
  return clamp(col, 0.0, 1.0);
}

void main() {
  float time = iTime * uMotion;
  vec3 flatInk = vec3(0.02, 0.02, 0.03);
  vec3 colored = grainientColor(vLogoUv, time);
  vec3 meshGradient = mix(flatInk, colored, uGradientMix);

  // The custom shader does not receive Three.js lights, so model a restrained
  // studio key light here. It catches the bevel during the tilt and makes the
  // mobile geometry read as polished 3D without another texture or render pass.
  vec3 normal = normalize(vViewNormal);
  vec3 keyDirection = normalize(vec3(-0.38, 0.52, 0.76));
  float facing = smoothstep(0.05, 0.82, abs(normal.z));
  float facingShade = mix(1.0, mix(0.78, 1.0, facing), uGradientMix);
  meshGradient *= facingShade;
  float bevel = 1.0 - smoothstep(0.58, 0.96, abs(normal.z));
  float keyLight = dot(normal, keyDirection) * 0.5 + 0.5;
  float bevelShade = mix(0.86, 1.08, keyLight);
  meshGradient *= mix(1.0, bevelShade, bevel * uGradientMix);
  vec3 reflection = reflect(-keyDirection, normal);
  float sheen = pow(max(dot(reflection, vec3(0.0, 0.0, 1.0)), 0.0), 22.0);
  meshGradient += vec3(0.16, 0.18, 0.24) * sheen * (0.22 + bevel * 0.78) * uGradientMix;

  vec2 rimTexel = 50.0 / uLogoTextureSize;
  // Diagonals reach the same Euclidean distance as the orthogonal taps so the
  // dilation is isotropic (a disk, not a plus). With only the 4 orthogonal
  // taps, convex corners were missed and the inner gradient bled to the edge.
  vec2 rimDiag = rimTexel * 0.7071;
  float alphaCenter = texture2D(uLogoMask, vLogoUv).a;
  float alphaLeft = texture2D(uLogoMask, vLogoUv - vec2(rimTexel.x, 0.0)).a;
  float alphaRight = texture2D(uLogoMask, vLogoUv + vec2(rimTexel.x, 0.0)).a;
  float alphaDown = texture2D(uLogoMask, vLogoUv - vec2(0.0, rimTexel.y)).a;
  float alphaUp = texture2D(uLogoMask, vLogoUv + vec2(0.0, rimTexel.y)).a;
  float alphaUL = texture2D(uLogoMask, vLogoUv + vec2(-rimDiag.x, rimDiag.y)).a;
  float alphaUR = texture2D(uLogoMask, vLogoUv + vec2(rimDiag.x, rimDiag.y)).a;
  float alphaDL = texture2D(uLogoMask, vLogoUv + vec2(-rimDiag.x, -rimDiag.y)).a;
  float alphaDR = texture2D(uLogoMask, vLogoUv + vec2(rimDiag.x, -rimDiag.y)).a;
  float maximumAlpha = max(max(alphaLeft, alphaRight), max(alphaDown, alphaUp));
  maximumAlpha = max(maximumAlpha, max(max(alphaUL, alphaUR), max(alphaDL, alphaDR)));
  maximumAlpha = max(maximumAlpha, alphaCenter);

  float outsideFill = 1.0 - smoothstep(0.18, 0.72, alphaCenter);
  float nearFilledShape = smoothstep(0.12, 0.78, maximumAlpha);
  float rimMask = outsideFill * nearFilledShape;
  float whiteRim = smoothstep(0.06, 0.42, rimMask) * uRimMix;
  float solidWhiteRim = smoothstep(0.32, 0.7, rimMask) * uRimMix;

  vec3 finalColor = mix(meshGradient, vec3(1.0), clamp(whiteRim, 0.0, 1.0));
  finalColor = mix(finalColor, vec3(1.0), clamp(solidWhiteRim, 0.0, 1.0));
  finalColor = mix(finalColor, vec3(1.0), clamp(uWhiteMix, 0.0, 1.0));
  finalColor = mix(finalColor, vec3(0.045, 0.055, 0.08), clamp(uBlackMix, 0.0, 1.0));
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  finalColor += (dither / 400.0) * (1.0 - clamp(whiteRim, 0.0, 1.0));

  gl_FragColor = vec4(finalColor, 1.0);
}
`

/** Grainient-style gradient on logo letters with Blueprint brand colors. */
export function useLogoGradientMaterial(lite = false) {
  const gl = useThree((state) => state.gl)
  const reducedMotion = useReducedMotion()
  const logoMaskUrl = lite ? LOGO_MASK_MOBILE_URL : LOGO_MASK_URL
  const [logoMask, setLogoMask] = useState<THREE.Texture>(() => createFallbackLogoMask())

  useEffect(() => {
    let disposed = false
    const loader = new THREE.TextureLoader()

    loader.load(
      logoMaskUrl,
      (texture) => {
        if (disposed) {
          texture.dispose()
          return
        }
        configureLogoMask(texture, gl)
        setLogoMask((previous) => {
          if (previous !== texture) previous.dispose()
          return texture
        })
        // The hero is now textured and rendering — let the intro reveal.
        markLogoSceneReady()
      },
      undefined,
      () => {
        if (!disposed) setLogoMask((previous) => previous ?? createFallbackLogoMask())
        // Even on failure the logo renders with its fallback mask; don't hang.
        markLogoSceneReady()
      }
    )

    return () => {
      disposed = true
    }
  }, [gl, logoMaskUrl])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        precision: "highp",
        uniforms: {
          uLogoMask: { value: logoMask },
          uLogoTextureSize: {
            value: new THREE.Vector2(LOGO_TEXTURE_SIZE[0], LOGO_TEXTURE_SIZE[1]),
          },
          iTime: { value: 0 },
          uMotion: { value: reducedMotion ? 0 : 1 },

          uTimeSpeed: { value: 0.58 },
          uColorBalance: { value: 0.0 },
          uWarpStrength: { value: 2.5 },
          uWarpFrequency: { value: 4.6 },
          uWarpSpeed: { value: 2.1 },
          uWarpAmplitude: { value: 38.0 },
          uBlendAngle: { value: 48.0 },
          uBlendSoftness: { value: 0.11 },
          uRotationAmount: { value: 340.0 },
          uNoiseScale: { value: 1.7 },
          uGrainAmount: { value: 0.058 },
          uGrainScale: { value: 2.8 },
          uGrainAnimated: { value: 1.0 },
          uContrast: { value: 1.0 },
          uGamma: { value: 1.06 },
          uSaturation: { value: 0.85 },
          uCenterOffset: { value: new THREE.Vector2(0, 0) },
          uZoom: { value: 0.88 },
          uColor1: { value: BRAND_COLOR1.clone() },
          uColor2: { value: BRAND_COLOR2.clone() },
          uColor3: { value: BRAND_COLOR3.clone() },
          uGradientMix: { value: 1 },
          uRimMix: { value: 1 },
          uWhiteMix: { value: 0 },
          uBlackMix: { value: 0 },
        },
        vertexShader: VERTEX_SHADER,
        fragmentShader: (lite ? "#define LITE_LOGO\n" : "") + FRAGMENT_SHADER,
        side: THREE.FrontSide,
        toneMapped: false,
        depthTest: true,
        depthWrite: true,
      }),
    [logoMask, reducedMotion, lite]
  )

  useEffect(() => {
    material.uniforms.uLogoMask.value = logoMask
  }, [material, logoMask])

  useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    const { phase: livePhase, progress: liveProgress } = introSnapshotRef.current
    const elapsed = state.clock.elapsedTime
    const loadingMotion = introSmoothstep(0.45, 1, liveProgress)
    const motionStrength = reducedMotion ? 0 : livePhase === "loading" ? loadingMotion : 1
    const animatedTime = reducedMotion ? 0 : elapsed

    if (livePhase === "loading") {
      // Stay a flat black silhouette early, then bloom into colour + rim.
      material.uniforms.uGradientMix.value = introSmoothstep(0.2, 1.0, liveProgress)
      material.uniforms.uRimMix.value = introSmoothstep(0.5, 1.0, liveProgress)
      material.uniforms.uMotion.value = motionStrength
      material.uniforms.iTime.value = animatedTime
      return
    }

    const { whiteMix, blackMix } = logoLayoutRef.current
    const solidMix = Math.max(whiteMix, blackMix)
    const brandMix = 1 - solidMix

    material.uniforms.uGradientMix.value = brandMix
    material.uniforms.uRimMix.value = brandMix
    material.uniforms.uWhiteMix.value = whiteMix
    material.uniforms.uBlackMix.value = blackMix
    material.uniforms.uMotion.value = reducedMotion ? 0 : 1
    material.uniforms.iTime.value = animatedTime
  })

  return material
}

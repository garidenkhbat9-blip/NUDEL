import * as THREE from 'three';

/** Creates a realistic multi-octave PBR river material with perturbed wave normals, channel depth color, and shoreline foam */
export function createAnimatedRiverMaterial(
  isSoftwareGl: boolean,
  flowStrength = 1.0,
): {
  material: THREE.MeshPhysicalMaterial;
  updateTime: (elapsed: number) => void;
} {
  const uniforms = {
    uTime: { value: 0 },
    uFlowStrength: { value: flowStrength },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0c4359'),
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: isSoftwareGl ? 0.35 : 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.333,
    reflectivity: 0.92,
    transparent: true,
    opacity: flowStrength > 0.5 ? 0.82 : 0.88,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFlowStrength = uniforms.uFlowStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uFlowStrength;
        varying vec3 vWorldPos;
        varying vec2 vRiverUv;
        varying vec3 vViewTan;
        varying vec3 vViewBitan;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRiverUv = uv;
        float t = uTime * (0.65 + 0.55 * uFlowStrength);
        float w1 = sin(position.x * 0.45 - t * 2.2 + sin(position.z * 0.5)) * 0.032;
        float w2 = cos(position.x * 0.92 - t * 2.8 + position.z * 0.72) * 0.022;
        float w3 = sin(position.x * 1.85 - t * 3.5 - position.z * 1.15) * 0.012;
        transformed.y += (w1 + w2 + w3) * (0.35 + 0.65 * uFlowStrength);
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vViewTan = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        vViewBitan = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uFlowStrength;
        varying vec3 vWorldPos;
        varying vec2 vRiverUv;
        varying vec3 vViewTan;
        varying vec3 vViewBitan;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float ft = uTime * (0.8 + 0.9 * uFlowStrength);
        float edgeDist = min(vRiverUv.y, 1.0 - vRiverUv.y);
        float depthMix = smoothstep(0.02, 0.36, edgeDist);

        // Shallow turquoise-emerald gravel margins transitioning into deep alpine river teal
        vec3 shallowCol = vec3(0.11, 0.44, 0.46);
        vec3 deepCol = vec3(0.025, 0.16, 0.25);
        diffuseColor.rgb = mix(shallowCol, deepCol, depthMix);

        // Elongated downstream current streaks & turbulent eddies
        float streamA = sin(vWorldPos.x * 0.52 - ft * 2.6 + sin(vWorldPos.z * 1.4) * 1.3) * 0.5 + 0.5;
        float streamB = cos(vWorldPos.x * 1.15 - ft * 3.8 + vWorldPos.z * 2.3) * 0.5 + 0.5;
        float streak = pow(streamA * streamB, 1.65);

        // Delicate lacy whitewater foam hugging shallow banks
        float bankNoise = sin(vWorldPos.x * 1.35 - ft * 2.1) * 0.35 + cos(vWorldPos.x * 2.9 - ft * 3.1) * 0.25;
        float shoreFoam = (1.0 - smoothstep(0.0, 0.095 + bankNoise * 0.03, edgeDist)) * uFlowStrength;
        shoreFoam *= smoothstep(0.15, 0.85, streamB);

        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.62, 0.72), streak * 0.22 * uFlowStrength);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.94, 0.98), clamp(shoreFoam * 0.75 + pow(streak, 3.0) * 0.18 * uFlowStrength, 0.0, 0.85));
        diffuseColor.a = mix(0.62, 0.90, depthMix) + shoreFoam * 0.14;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float nt = uTime * (0.75 + 0.85 * uFlowStrength);
        float pX = vWorldPos.x;
        float pZ = vWorldPos.z;
        // Multi-octave directional water ripple slope derivatives
        float dhdx =
          cos(pX * 0.85 - nt * 2.4 + pZ * 0.45) * 0.09 +
          cos(pX * 2.15 - nt * 3.7 - pZ * 1.35) * 0.075 +
          cos(pX * 4.4 - nt * 5.2 + pZ * 2.6) * 0.055;
        float dhdz =
          sin(pZ * 1.2 + pX * 0.38 - nt * 1.9) * 0.11 +
          cos(pZ * 2.8 - pX * 1.1 + nt * 3.1) * 0.08 +
          sin(pZ * 5.2 + pX * 2.2 - nt * 4.4) * 0.06;
        float nScale = 0.45 + 0.55 * uFlowStrength;
        normal = normalize(normal + vViewTan * (-dhdx * nScale) + vViewBitan * (-dhdz * nScale));`,
      );
  };

  return {
    material,
    updateTime: (elapsed: number) => {
      uniforms.uTime.value = elapsed;
    },
  };
}

/** Creates single-pass reflective architectural glass without multi-pass transmission overhead */
export function createArchitecturalGlassMaterial(
  colorHex: string | number,
  _isSoftwareGl: boolean,
  opacity = 0.42,
): THREE.MeshPhysicalMaterial {
  const visualOpacity = Math.max(0.32, Math.min(0.68, opacity));
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.05,
    metalness: 0.28,
    transparent: true,
    opacity: visualOpacity,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
    envMapIntensity: 1.65,
    depthWrite: false,
  });
}

/** Creates an atmospheric sky gradient dome shader matching horizon fog seamlessly */
export function createSkyGradientDome(initialHorizonHex: number) {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x060b16) },
    uHorizonColor: { value: new THREE.Color(initialHorizonHex) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = smoothstep(-0.05, 0.58, h);
        vec3 col = mix(uHorizonColor, uTopColor, t);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), material);
  return {
    mesh,
    uniforms,
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

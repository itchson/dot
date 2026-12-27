import {
  Color,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  LinearMipMapLinearFilter,
  MeshPhysicalMaterial,
  RepeatWrapping,
} from 'three'

export function studio(scene) {
  scene.add(new HemisphereLight(0xfffaff, 0xaabbd9, 1.42))
  function softbox(color, power, x, y, z) {
    const light = new DirectionalLight(color, power)
    light.position.set(x, y, z)
    scene.add(light)
  }
  softbox(0xfff8f0, 2.25, -4, 6, 4.5)
  softbox(0xcadfff, 0.82, 4, 0.6, 3.2)
  softbox(0xdcd7ff, 1.6, 3.5, 3, -4)
  softbox(0xa4ccff, 0.87, -3, -2, -3)
}

function randomSource(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function grainTexture() {
  const random = randomSource(573)
  const grain = Uint8Array.from({ length: 256 * 256 * 4 }, () => Math.floor(random() * 256))
  const texture = new DataTexture(grain, 256, 256)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipMapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// Measure distance in the two live eye frames, including the arc of a wink.
export const eyeField = `
uniform mat4 eyeL, eyeR;
uniform vec2 bend, flexL, flexR;
uniform vec4 warpL, warpR;
float eyeDist(vec3 q, float curve, vec4 warp, vec2 flex) {
  q.y -= curve * (.5 - q.x*q.x);
  float k = q.y*warp.x-q.x*warp.y;
  float tug = warp.z*dot(q.xy,warp.xy)+warp.w+flex.x*k+flex.y*(k*k-.35);
  q.xy -= warp.xy*tug/(1.+warp.z);
  q.z *= .68;
  return dot(q,q);
}
float clearance(vec3 p) {
  return min(eyeDist((eyeL*vec4(p,1.)).xyz, bend.x, warpL, flexL), eyeDist((eyeR*vec4(p,1.)).xyz, bend.y, warpR, flexR));
}`

export function fleece(sockets, grain) {
  const material = new MeshPhysicalMaterial({
    color: new Color(0xf8f8fd),
    roughness: 0.84,
    sheen: 0.52,
    sheenColor: 0xe6efff,
    sheenRoughness: 0.8,
    specularIntensity: 0.28,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain }
    Object.assign(shader.uniforms, sockets)
    shader.vertexShader =
      'attribute vec3 rest; varying vec3 bindPoint, livePoint; varying mat3 coatFrame;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbindPoint = rest; livePoint = position; coatFrame = normalMatrix;'
      )
    shader.fragmentShader =
      `
      varying vec3 bindPoint, livePoint;
      varying mat3 coatFrame;
      uniform sampler2D grain;
      ${eyeField}
      // Two scales of combed pile plus a much coarser curl field. Sample the
      // undeformed surface so even the finest strands stretch with the skin.
      vec3 nap(vec2 q) {
        vec2 drift = texture2D(grain,q*.084).xy - .5;
        q += drift*.02 + (texture2D(grain,q*.031).zw - .5)*.043;
        vec3 longHair = texture2D(grain,q*vec2(.96,.195)).rgb;
        vec3 shortHair = texture2D(grain,q*vec2(2.38,.86)).bgr;
        return longHair*.60 + shortHair*.40 - .5;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 q = bindPoint;
        vec3 warp = abs(q*q*q*q);
        warp /= dot(warp,vec3(1.));
        vec3 detail = nap(q.xy + vec2(.32*q.y*q.y,.0)) * warp.z
                    + nap(q.zy + vec2(.16*q.y*q.y,.0)) * warp.x
                    + nap(q.xz) * warp.y;
        normal = normalize(normal + coatFrame*detail*.41);
        float r2 = clearance(livePoint + vec3(-.003,.006,0.));
        float occlusion = .49*exp(-r2*.97) + .26*(1. - smoothstep(.85,1.36,r2));
        diffuseColor.rgb *= (1.0 + .36*detail.z)*(1.-occlusion);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float softEdge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
        outgoingLight += softEdge*vec3(.122,.14,.184);
        #include <opaque_fragment>
      `
        )
  }
  return material
}

// Soft rectangular catchlights, a narrow return card and blue light passing
// through the lower edge give the black cabochons depth even at icon size.
export function obsidian() {
  const material = new MeshPhysicalMaterial({
    color: 0x010307,
    roughness: 0.23,
    clearcoat: 0.38,
    clearcoatRoughness: 0.165,
    specularIntensity: 0.14,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 rest; varying vec3 eyePoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\neyePoint = rest;')
    shader.fragmentShader =
      'varying vec3 eyePoint;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 n = normal;
        float edge = 1. - abs(n.z);
        vec2 card = (n.xy - vec2(-.275,.39)) / vec2(.24,.165);
        float highlight = 1. - smoothstep(.38,1.2,length(card));
        float side = exp(-150.*abs(n.x-.69)) * smoothstep(-.36,.28,n.y);
        float bounce = smoothstep(.06,.98,-eyePoint.y+.32*eyePoint.x);
        float rim = length(eyePoint.xy)-.92;
        float caustic = exp(-138.*rim*rim)*smoothstep(-.6,.88,eyePoint.x);
        float glint = 1.-smoothstep(.0,.38,length(card+vec2(.18,-.21)));
        outgoingLight *= .12;
        outgoingLight += vec3(.0006,.001,.003) + vec3(.004,.018,.048)*pow(bounce,3.)
                       + vec3(.034,.095,.168)*bounce*bounce*caustic
                       + vec3(.055,.07,.089)*pow(edge,2.)
                       + vec3(.31,.35,.42)*highlight + vec3(.16)*exp(-dot(card,card)*.68) + vec3(.74)*glint
                       + vec3(.14,.16,.25)*side
                       + vec3(.008,.009,.013)*smoothstep(.11,.74,n.y);
        #include <opaque_fragment>
      `
      )
  }
  return material
}

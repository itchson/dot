import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  Mesh,
  RGBAFormat,
  RGBAIntegerFormat,
  ShaderMaterial,
  UnsignedShortType,
} from 'three'
import { eyeField } from './materials.js'

// One procedural draw. The strand ID selects a triangle and a repeatable
// barycentric location. No per-strand buffer or per-frame hair simulation.
export function makePile(surface, sockets, count, grain) {
  const { rest, position, normal } = surface.attributes
  const width = 512
  const height = Math.ceil((rest.count * 2) / width)
  const buffer = new Float32Array(width * height * 4)
  const skin = new DataTexture(buffer, width, height, RGBAFormat, FloatType)
  const indices = surface.index.array
  const rows = Math.ceil(indices.length / 3 / width)
  const roots = new Uint16Array(width * rows * 4)
  for (let i = 0, j = 0; i < indices.length; i += 3, j += 4) {
    roots[j] = indices[i]
    roots[j + 1] = indices[i + 1]
    roots[j + 2] = indices[i + 2]
  }
  const faces = new DataTexture(roots, width, rows, RGBAIntegerFormat, UnsignedShortType)
  faces.needsUpdate = true
  const geom = new BufferGeometry()
  geom.setDrawRange(0, count * 3)
  const material = new ShaderMaterial({
    uniforms: { skin: { value: skin }, faces: { value: faces }, grain: { value: grain }, ...sockets },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `
      uniform highp sampler2D skin;
      uniform highp usampler2D faces;
      uniform sampler2D grain;
      ${eyeField}
      varying vec4 colorFade;
      ivec2 at(uint id) {
        int i = int(id)*2;
        return ivec2(i%512, i/512);
      }
      void main() {
        int id = gl_VertexID / 3, corner = gl_VertexID % 3;
        vec2 tip = vec2(corner == 0 ? -1. : (corner == 1 ? 1. : 0.), corner == 2 ? 1. : 0.);
        int face = (id * 3571) % ${indices.length / 3};
        uvec3 tri = texelFetch(faces,ivec2(face%512,face/512),0).rgb;
        vec4 seed = texelFetch(grain,ivec2(id%256,(id/256)%256),0);
        float r = sqrt(seed.x);
        vec3 w = vec3(1.-r, seed.y*r, (1.-seed.y)*r);
        ivec2 a = at(tri.x), b = at(tri.y), c = at(tri.z), k = ivec2(1,0);
        vec4 p = texelFetch(skin,a,0)*w.x + texelFetch(skin,b,0)*w.y + texelFetch(skin,c,0)*w.z;
        vec4 d = texelFetch(skin,a+k,0)*w.x + texelFetch(skin,b+k,0)*w.y + texelFetch(skin,c+k,0)*w.z;
        vec3 n = normalize(d.xyz);
        vec3 N = normalize(normalMatrix * n);
        if (N.z < -.22) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        vec2 q = vec2(p.w,d.w);
        float clear = smoothstep(.98,1.94,clearance(p.xyz));
        float angle = seed.z * 6.2831853;
        vec3 comb = vec3(.48*sin(q.y*7.0+q.x*5.) + .33*sin(q.x*19.+q.y*26.), -1., .18);
        comb += vec3(cos(angle),sin(angle),cos(angle*3.))*.48;
        float len = (.019 + .029 * seed.w) * clear;
        vec3 fiber = (n*.58 + (comb - n*dot(comb,n))*.87) * len;
        vec3 v = (modelViewMatrix*vec4(p.xyz,1.)).xyz;
        vec3 f = mat3(modelViewMatrix)*fiber;
        vec2 across = normalize(vec2(-f.y, f.x) + vec2(.000001));
        v += f * tip.y;
        v.xy += across*.0024*tip.x;
        gl_Position = projectionMatrix*vec4(v,1.);
        float light = max(0.,dot(N,normalize(vec3(-4.,6.,4.5))));
        float fill = max(0.,dot(N,normalize(vec3(4.,.6,3.2))));
        float back = max(0.,dot(N,normalize(vec3(3.5,3.,-4.))));
        vec3 tint = vec3(.30,.34,.42) + N.y*vec3(.14,.11,.075)
                  + light*vec3(.68,.64,.62) + fill*vec3(.157,.195,.27)
                  + back*vec3(.31,.3,.48);
        float edge = 1. - smoothstep(.0,.53,abs(N.z));
        tint += vec3(.10,.11,.16)*edge;
        tint *= .55 + .64*seed.w + .34*tip.y;
        float alpha = (.335 + .38*edge) * clear * smoothstep(-.22,.05,N.z);
        colorFade = vec4(tint, alpha*(1.-.76*tip.y));
      }
    `,
    fragmentShader: `
      varying vec4 colorFade;
      void main() {
        gl_FragColor = colorFade;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(geom, material)
  mesh.frustumCulled = false
  function update() {
    if (!mesh.visible) return
    const p = position.array,
      n = normal.array
    for (let i = 0, j = 0; i < p.length; i += 3, j += 8) {
      buffer[j] = p[i]
      buffer[j + 1] = p[i + 1]
      buffer[j + 2] = p[i + 2]
      buffer[j + 3] = rest.array[i]
      buffer[j + 4] = n[i]
      buffer[j + 5] = n[i + 1]
      buffer[j + 6] = n[i + 2]
      buffer[j + 7] = rest.array[i + 1]
    }
    skin.needsUpdate = true
  }
  return { mesh, update }
}

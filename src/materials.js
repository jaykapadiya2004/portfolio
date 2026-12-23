import * as THREE from 'three';

// One set of light and air shared by everything in the film.
export const air = {
  uTime: { value: 0 },
  uFog: { value: new THREE.Color() },
  uHigh: { value: new THREE.Color() },
  uSun: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, .1, -1) },
  uSunR: { value: .1 },
  uDensity: { value: .011 },
  uPoint: { value: new THREE.Vector3(0, -99, 0) }, // where the pointer lands in the world
};

export const common = /* glsl */`
uniform float uTime, uSunR, uDensity;
uniform vec3 uFog, uHigh, uSun, uSunDir, uPoint;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ return noise(p) * .5 + noise(p * 2.1) * .3 + noise(p * 4.3) * .2; }
// Colour of the air in a direction: dark overhead, thick at the horizon, burning around the disc.
vec3 airColor(vec3 d){
  float s = max(dot(d, uSunDir), 0.);
  vec3 c = mix(uFog, uHigh, smoothstep(-.02, .62, abs(d.y)));
  return c + uSun * (pow(s, 7.) * .16 + pow(s, 60.) * .32) * (.35 + uSunR * 3.2);
}
`;

const none = '';

// Every solid object: lit from behind by the disc, softly filled from the front, then lost in the air.
export function solid({ vert = none, frag = none, head = none, uniforms = {}, side = THREE.FrontSide } = {}) {
  return new THREE.ShaderMaterial({
    side,
    uniforms: { ...air, uA: { value: 0 }, uBase: { value: new THREE.Color('#15120f') }, ...uniforms },
    vertexShader: common + head + /* glsl */`
      attribute vec4 aData;
      uniform float uA;
      varying vec3 vW, vN, vL; varying vec4 vD; varying float vG;
      mat3 rotY(float a){ float s = sin(a), c = cos(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      mat3 rotX(float a){ float s = sin(a), c = cos(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
      void main(){
        vec3 p = position, n = normal, shift = vec3(0.);
        mat4 im = mat4(1.);
        #ifdef USE_INSTANCING
          im = instanceMatrix;
        #endif
        vec3 o = (modelMatrix * im * vec4(0.,0.,0.,1.)).xyz;
        vD = aData; vL = position; vG = 0.;
        ${vert}
        vec4 w = modelMatrix * im * vec4(p, 1.);
        w.xyz += shift;
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(im) * n);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: common + head + /* glsl */`
      uniform float uA; uniform vec3 uBase;
      varying vec3 vW, vN, vL; varying vec4 vD; varying float vG;
      void main(){
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
        vec3 base = uBase, glow = vec3(0.);
        float grain = fbm(vW * vec3(1.1, .45, 1.1));
        ${frag}
        base *= .55 + grain * .9;
        float back = max(dot(N, normalize(uSunDir + vec3(0., .25, 0.))), 0.);
        float rim = pow(1. - abs(dot(N, V)), 3.) * smoothstep(-.3, .7, dot(-V, uSunDir));
        vec3 R = reflect(-V, N);
        float spec = pow(max(dot(R, uSunDir), 0.), 18.) * (.4 + grain);
        vec3 col = base * (mix(uFog, uSun, .25) * (.55 + .45 * N.y) + uSun * back * 2.4);
        col += uSun * (rim * .35 + spec * .55);
        col += base * airColor(R) * .5;
        col += glow;
        float f = 1. - exp(-pow(dist * uDensity, 1.7));
        f = max(f, smoothstep(5., 0., vW.y) * smoothstep(20., 90., dist) * .45); // mist pools near the ground
        gl_FragColor = vec4(mix(col, airColor(-V), f), 1.);
      }`,
  });
}

export const skyMaterial = new THREE.ShaderMaterial({
  uniforms: air, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = c.xyww; }`,
  fragmentShader: common + /* glsl */`
    varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir), col = airColor(d);
      float a = acos(clamp(dot(d, uSunDir), -1., 1.));
      float cloud = fbm(vec3(d.x * 5. + uTime * .012, d.y * 22., d.z * 2.));
      col *= .84 + cloud * .32;
      float veil = 1. - smoothstep(.5, .75, cloud) * .28 * smoothstep(uSunR, -uSunR, d.y - uSunDir.y);
      float disc = 1. - smoothstep(uSunR * .985, uSunR * 1.015, a);
      gl_FragColor = vec4(mix(col, uSun * 1.55 * veil, disc), 1.);
    }`,
});

// Wet ground. tDiffuse/textureMatrix/color are filled in by three's Reflector.
export const floorShader = {
  name: 'WetGround',
  uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, uMirror: { value: 1 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix * vec4(position, 1.); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
  fragmentShader: common + /* glsl */`
    uniform sampler2D tDiffuse; uniform float uMirror; varying vec4 vUv; varying vec3 vW;
    void main(){
      vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
      float puddle = smoothstep(.36, .6, fbm(vec3(vW.xz * .07, 1.)));
      float e = .06, k = 1.6;
      vec3 q = vec3(vW.xz * k, uTime * .35);
      vec2 rip = vec2(noise(q + vec3(e,0.,0.)) - noise(q - vec3(e,0.,0.)), noise(q + vec3(0.,e,0.)) - noise(q - vec3(0.,e,0.)));
      float rough = mix(.5, .1, puddle);
      vec2 off = rip * rough * smoothstep(120., 0., dist);
      float fres = .12 + .88 * pow(1. - max(V.y, 0.), 4.);
      vec3 R = reflect(-V, normalize(vec3(off.x, 1., off.y)));
      vec3 mir = airColor(R);
      if (uMirror > .5) mir = texture2D(tDiffuse, vUv.xy / vUv.w + off * .16).rgb;
      else { float a = acos(clamp(dot(R, uSunDir), -1., 1.)); mir += uSun * (1. - smoothstep(uSunR * .7, uSunR * 1.3, a)); }
      vec3 ground = uFog * .16 * (.6 + fbm(vec3(vW.xz * .9, 3.)));
      vec3 col = ground + min(mir, vec3(2.)) * fres * mix(.4, .92, puddle);
      float f = 1. - exp(-pow(dist * uDensity, 1.7));
      gl_FragColor = vec4(mix(col, airColor(-V * vec3(1., .0, 1.)), f), 1.);
    }`,
};

// Last pass: light shafts from the disc, lens falloff, grain, film curve.
export const gradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: air.uTime, uSunUv: { value: new THREE.Vector3() }, uSun: air.uSun,
    uWhite: { value: 0 }, uWhiteCol: { value: new THREE.Color('#efe9dc') }, uOpen: { value: 0 }, uSpeed: { value: 0 }, uShaft: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uWhite, uOpen, uSpeed, uShaft; uniform vec3 uSunUv, uSun, uWhiteCol; varying vec2 vUv;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 c = vUv - .5;
      vec2 ca = c * dot(c, c) * (.0025 + uSpeed * .01);
      vec3 col = vec3(texture2D(tDiffuse, vUv - ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + ca).b);
      float n = h(gl_FragCoord.xy + fract(uTime) * 61.), shaft = 0.;
      if (uSunUv.z > .01) {
        vec2 stp = (uSunUv.xy - vUv) * .82 / 26., q = vUv + stp * n;
        for (int i = 0; i < 26; i++) {
          vec3 s = texture2D(tDiffuse, clamp(q, 0., 1.)).rgb;
          shaft += smoothstep(.75, 1.7, dot(s, vec3(.3, .55, .15))) * (1. - float(i) / 30.);
          q += stp;
        }
        col += uSun * shaft / 26. * .5 * uSunUv.z * uShaft;
      }
      col *= 1. - dot(c, c) * .75;
      col = mix(col, uWhiteCol, uWhite);
      col *= uOpen;
      col = (col * (2.2 * col + .1)) / (col * (1.9 * col + .72) + .16); // film shoulder and toe
      col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
      col += (h(gl_FragCoord.xy + fract(uTime * 1.7) * 113.) - .5) * .034;
      gl_FragColor = vec4(col, 1.);
    }`,
};

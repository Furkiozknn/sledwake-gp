import * as THREE from 'three';
import { V, rng, clamp } from './core.js';
import { L } from './track.js';

// Comic look shared by everything: plain sRGB colours, three hard light bands with lavender shade, halftone dots, ink hulls, pale haze.
export const rgb = hex => { const c = new THREE.Color(); c.r = ((hex >> 16) & 255) / 255; c.g = ((hex >> 8) & 255) / 255; c.b = (hex & 255) / 255; return c; };
function noiseTex(n = 256) {
  const r = rng(808), out = new Uint8Array(n * n * 4), sum = Array.from({ length: 4 }, () => new Float64Array(n * n)); // four channels, each four layers of smooth value noise
  for (let c = 0; c < 4; c++) for (const [q, k] of [[8, .5], [16, .27], [32, .15], [64, .08]]) { const g = new Float32Array(q * q), S = sum[c]; for (let i = 0; i < g.length; i++) g[i] = r(); for (let y = 0; y < n; y++) { const fy = y * q / n, b = fy | 0, w = fy - b, v = w * w * (3 - 2 * w), r0 = b * q, r1 = ((b + 1) % q) * q; for (let x = 0; x < n; x++) { const fx = x * q / n, a = fx | 0, a1 = (a + 1) % q, z = fx - a, u = z * z * (3 - 2 * z), A = g[r0 + a], C = g[r1 + a]; S[y * n + x] += ((A + (g[r0 + a1] - A) * u) * (1 - v) + (C + (g[r1 + a1] - C) * u) * v) * k; } } }
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = 255 * clamp((sum[c][i] - .5) * 1.5 + .5);
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const DISC = V(-.5, .3, -.81).normalize();       // where the sun hangs; its light comes from higher up
export const U = {
  uTime: { value: 0 }, uDisc: { value: DISC }, uSun: { value: V(-.5, .78, -.38).normalize() }, uRes: { value: new THREE.Vector2(1, 1) }, uDot: { value: 5 }, uPx: { value: 1 }, uNoise: { value: noiseTex() },
  uLit: { value: rgb(0xFFFCF4) }, uShd: { value: rgb(0x9C97E2) }, uFog: { value: .0006 }, uBliz: { value: 0 },
};
// Sky colour in a direction; the haze fades into exactly this, so far things never pop. In a blizzard zone the haze closes in.
export const SKY = `
uniform vec3 uDisc; uniform float uTime;
vec3 skyBase(vec3 d){ float h=max(d.y,0.),m=max(dot(d,uDisc),0.),m2=m*m,m4=m2*m2,m8=m4*m4; vec3 c=mix(vec3(.80,.90,1.),vec3(1.,.87,.80),m4); c=mix(c,vec3(.55,.83,.99),smoothstep(0.,.17,h)); c=mix(c,vec3(.33,.57,.95),smoothstep(.12,.44,h)); c=mix(c,vec3(.27,.30,.74),smoothstep(.42,1.,h)); return c+vec3(.2,.12,.04)*m8*m8; }`;
// On touch devices the haze of the big still surfaces is worked out per corner instead of per pixel (LITE): it changes slowly, nobody sees the difference.
export const LITE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? { LITE: 1 } : {};
const HAZE = `
#ifdef LITE
varying vec4 vHz; vec3 haze(vec3 c,vec3 toP,float dist,float k){ return mix(c,vHz.rgb,vHz.a*k); }
#else
uniform float uBliz; vec3 haze(vec3 c,vec3 toP,float dist,float k){ float f=1.-exp(-dist*(uFog+uBliz*.0062)*k); vec3 d=toP/dist; return mix(c,mix(skyBase(normalize(vec3(d.x,max(d.y,0.)*.5+.02,d.z))),vec3(.86,.91,1.),uBliz*.7),f); }
#endif
`;
const HAZEV = `
#ifdef LITE
uniform float uFog,uBliz; varying vec4 vHz; ${SKY}
void hz(vec3 w){ vec3 E=w-cameraPosition; float l=length(E); vec3 d=E/l; vHz=vec4(mix(skyBase(normalize(vec3(d.x,max(d.y,0.)*.5+.02,d.z))),vec3(.86,.91,1.),uBliz*.7),1.-exp(-l*(uFog+uBliz*.0062))); }
#else
void hz(vec3 w){}
#endif
`;
const DOTS = `uniform float uDot; float dots(vec2 fc){ vec2 q=mat2(.707,-.707,.707,.707)*fc/uDot; return length(fract(q)-.5); }`;
const LIGHT = `
uniform vec3 uLit,uShd,uSun; ${DOTS}
vec3 band(vec3 N,float dd){ float d=dot(N,uSun); float a=smoothstep(-.02,.02,d-.05),b=smoothstep(-.02,.02,d-.6);
  float ht=(1.-a)*step(dd,.5*smoothstep(-.8,.08,d))*.34, ht2=a*(1.-b)*step(dd,.42*smoothstep(.16,.62,d))*.13;
  return mix(uShd,uLit,clamp(a*.8+ht+ht2+b*.2,0.,1.)); }`;
const HASH = `float h1(float n){ return fract(sin(n*127.1)*43758.5453); }`;

// ---------- the snow world: aE carries the distance to the face edges, aK the surface kind ----------
// Kinds: 0 plain, 1 snow, 2 wooden planks, 3 candy stripes, 4 ice, 5 garland lamp (aE.x: its number), 6 checkerboard, 7 rock with snow on its ledges, 8 pine tier, 9 frozen waterfall, 10 chevron board, 12 takes the colour of the instance
const WV = `
attribute vec4 aCol,aE; attribute float aK; varying vec3 vN,vW; varying vec4 vC,vE; flat varying int vK;
#ifdef USE_INSTANCING_COLOR
varying vec3 vI;
#endif
${HAZEV}
void main(){ vec4 p=vec4(position,1.); vec3 n=normal;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vI=instanceColor;
  #endif
  vec4 w=modelMatrix*p; vW=w.xyz; vN=mat3(modelMatrix)*n; vC=aCol; vE=aE; vK=int(aK+.5); hz(vW); gl_Position=projectionMatrix*viewMatrix*w; }`;
const WF = `
varying vec3 vN,vW; varying vec4 vC,vE; flat varying int vK; uniform float uFog; uniform sampler2D uNoise;
#ifdef TINT
varying vec3 vI;
#endif
${SKY}${HAZE}${LIGHT}${HASH}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 E=vW-cameraPosition; float dist=length(E); vec3 D=E/dist; vec3 c=vC.rgb; float em=vC.a,ink=0.,gl=0.; vec3 sn=vec3(.965,.98,1.);
  #ifdef TINT
    if(vK==12) c=vI;
  #endif
  vec2 e=vE.xy,s=vE.zw,q=min(e,s-e); float px=max(length(vec2(dFdx(e.x),dFdy(e.x))),length(vec2(dFdx(e.y),dFdy(e.y)))),ed=min(q.x,q.y),fade=1.-smoothstep(.35,1.6,px);
  if(vK==7){ // rock: broad violet layers, snow on every ledge that hangs over the edge in rounded tongues
    float n=texture2D(uNoise,vW.xz*.006+vW.y*.002).r,n2=texture2D(uNoise,vec2((vW.x-vW.z)*.034,vW.y*.02)).g; float y=vW.y*.06+n*2.2,b=fract(y); vec3 r=mix(c,c*vec3(.82,.82,.93),step(.5,b)); r=mix(r,r*vec3(1.12,1.1,1.05),step(.78,n2)); float hang=1.-e.y/s.y; float tg=texture2D(uNoise,vec2((vW.x+vW.z)*.055,.3)).b;
    float top=step(.42,N.y+(n2-.5)*.25); float drape=step(s.y*hang,1.4+tg*s.y*.34)*step(.02,N.y+.3); float w=max(top,drape*step(1.5,s.y)); c=mix(r,sn,w); ink=(1.-w)*(1.-smoothstep(px*.8+.05,px*1.9+.16,q.x*s.y*.4))*.16;
  } else if(vK==8){ float u=e.x,z=e.y; float zig=abs(fract(u*1.5)-.5)*2.; float w=step(.42+zig*.34,z); c=mix(mix(c,c*.78,step(z,.2+zig*.12)),sn,w);
  } else if(vK==9){ float n=texture2D(uNoise,vec2((vW.x+vW.z)*.14,vW.y*.012-uTime*.004)).r,n2=texture2D(uNoise,vec2((vW.x-vW.z)*.4,vW.y*.02)).g; c=mix(vec3(.46,.78,.95),vec3(.72,.93,1.),step(.47,n)); c=mix(c,sn,step(.6,n2)); gl=1.;
  } else if(vK==4){ float n=texture2D(uNoise,vW.xz*.05+vW.y*.043).r; float fr=1.-abs(dot(N,D)); c=mix(c,c*vec3(.80,.90,.98),step(.54,n)); c=mix(c,vec3(.93,.99,1.),step(.62,fr+(n-.5)*.5)*.75); c+=.35*step(.968,abs(dot(normalize(N+uSun*.4),normalize(-D+uSun)))); ink=(1.-smoothstep(px*.9+.02,px*1.9+.05,ed))*fade*.4; gl=1.;
  } else if(vK==5){ float ph=fract(e.x/6.-uTime*1.1); em=ph<.34?1.:.35; c=mix(c*.62,c,step(ph,.34)); if(ph<.34) c=mix(c,vec3(1.),.3*step(.75,dot(N,-D)));
  } else if(em<.5){
    if(vK==1){ float n=texture2D(uNoise,vW.xz*.021+vW.y*.013).g; c=mix(c,c*vec3(.90,.94,1.),step(.56,n)); c+=.12*step(.985,h1(floor(vW.x*3.)+floor(vW.z*3.)*57.))*(1.-smoothstep(20.,70.,dist)); }
    else if(vK==2){ float p=e.y/.62,f=fract(p); c*=.86+.2*h1(floor(p)+floor(s.x)); c=mix(c,c*.5,(1.-smoothstep(px*1.2+.04,px*3.+.1,min(f,1.-f)))*fade); }
    else if(vK==3){ float st=fract((s.x>90.?vW.x+vW.y*1.1+vW.z:e.x+e.y)/2.4); c=mix(sn,c,step(.5,st)); }
    else if(vK==6){ float t=min(s.x,s.y)/max(1.,floor(min(s.x,s.y)/1.1+.5)); c=mix(c,vec3(.13,.11,.22),mod(floor(e.x/t)+floor(e.y/t),2.)); }
    else if(vK==10){ float u=e.x/s.y*1.15,v=abs(e.y/s.y-.5); float run=step(.0,sin(uTime*7.-floor(u+v)*1.6)); c=mix(vec3(.90,.13,.18),mix(vec3(1.,.93,.86),vec3(1.),run),step(.5,fract(u+v))); c=mix(c,vec3(.13,.08,.2),step(ed,.14)); }
    if(vK!=1&&vK!=12) ink=(1.-smoothstep(px*.9+.02,px*1.9+.05,ed))*fade*.75;
  }
  vec3 Lt=band(N,dots(gl_FragCoord.xy)); if(gl>.5) Lt=mix(Lt,vec3(1.),.35); vec3 col=c*Lt; col*=1.-ink*.8; col+=c*vec3(.05,.10,.16)*smoothstep(.1,-.8,N.y)*(1.-em);  // the bright clouds below light the undersides
  col=mix(col,c*(1.02+.16*em),em);
  col=haze(col,E,dist,1.-em*.45); gl_FragColor=vec4(col,1.);
}`;
export const worldMat = (o = {}) => new THREE.ShaderMaterial({ vertexShader: WV, fragmentShader: WF, side: o.double ? THREE.DoubleSide : THREE.FrontSide, defines: { ...LITE, ...(o.tint ? { TINT: 1 } : {}) }, uniforms: { ...U } });
// Ink hull of the world: the same buffers turned inside out and pushed outwards by a fixed number of pixels.
const HV = `
attribute vec3 aS; attribute float aK; uniform vec2 uRes; uniform float uPx,uW; varying float vF; uniform float uFog,uBliz;
void main(){ vec4 p=vec4(position,1.); vec3 n=aS;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
  #endif
  vec4 w=modelMatrix*p; n=mat3(modelMatrix)*n; float dist=length(w.xyz-cameraPosition); vec4 c=projectionMatrix*viewMatrix*w; vec2 e=(projectionMatrix*viewMatrix*vec4(n,0.)).xy; float k=int(aK+.5)==5?0.:1.; c.xy+=normalize(e+1e-5)*uW*k*uPx*clamp(70./dist,.42,1.)*2./uRes*c.w; c.z+=.0004*c.w; vF=1.-exp(-dist*(uFog+uBliz*.0062)*1.15); gl_Position=c; }`;
export const hullMat = (w = 2.5) => new THREE.ShaderMaterial({ vertexShader: HV, fragmentShader: 'varying float vF; void main(){ gl_FragColor=vec4(mix(vec3(.10,.07,.19),vec3(.78,.88,1.),vF),1.); }', side: THREE.BackSide, uniforms: { ...U, uW: { value: w } } });

// ---------- sleds and riders: moved by up to 18 bone matrices ----------
// Paint kinds: 0 plain, 1 glossy paint, 2 checkerboard, 3 candy stripes, 4 cloth or skin, 5 fur, 6 knitted rings, 7 wood
export const NB = 18;
const BV = `
attribute vec4 aCol; attribute float aB,aK; uniform mat4 uB[${NB}]; varying vec3 vN,vW,vP; varying vec4 vC; flat varying int vK;
void main(){ mat4 b=uB[int(aB+.5)]; vec4 w=b*vec4(position,1.); vW=w.xyz; vN=mat3(b)*normal; vC=aCol; vP=position; vK=int(aK+.5); gl_Position=projectionMatrix*viewMatrix*w; }`;
const BF = `
varying vec3 vN,vW,vP; varying vec4 vC; flat varying int vK; uniform sampler2D uNoise; uniform float uFog,uHit,uGhost,uHeat,uShield,uFill,uIce; ${SKY}${HAZE.replace('#ifdef LITE', '#ifdef NEVER')}${LIGHT}
void main(){
  float dd=dots(gl_FragCoord.xy); if(uGhost>0.&&dd<.5*uGhost) discard;
  vec3 N=normalize(vN),E=vW-cameraPosition; float dist=length(E); vec3 D=E/dist; float em=vC.a; vec3 b=vC.rgb;
  if(vK==2){ vec3 g=floor(vP*4.6+.02); b=mix(b,vec3(.13,.11,.22),mod(g.x+g.y+g.z,2.)); } else if(vK==3) b=mix(vec3(1.,.98,.96),b,step(.5,fract((vP.x*.7+vP.y+vP.z)*2.1)));
  else if(vK==5){ float n=texture2D(uNoise,vP.xy*1.3+vP.z*1.1).g; b=mix(b,b*.86,step(.55,n)); } else if(vK==6) b=mix(b,vec3(1.,.98,.95),step(.5,fract(vP.y*3.6+vP.x*.2))); else if(vK==7){ b*=.9+.16*step(.5,fract(vP.x*3.1)); }
  vec3 c=b*band(N,dd); float fr=1.-max(dot(N,-D),0.);
  c+=vec3(.45,.62,.95)*smoothstep(.52,.56,max(N.y,0.)*.3+fr*.6)*.2*(1.-em);                  // cold sky on the edges
  c+=b*uFill*(.45+.55*step(.62+(dd-.3)*.25,1.-fr));                                           // soft light from the camera, so the back of a sled stays readable
  if(vK<4) c+=step(vK==1?.955:.972,dot(reflect(-uSun,N),-D))*.55*(1.-em); vec3 g=b; if(vC.a>.02&&vC.a<.3){ g=mix(b,vec3(1.,.50,.10),uHeat); em=.72; }
  c=mix(c,g*1.1,em); vec3 fz=mix(vec3(.42,.74,.95),vec3(.86,.97,1.),step(.45,texture2D(uNoise,vP.xy*.5+vP.z*.4).r*.6+dot(N,uSun)*.4)); c=mix(c,fz,uIce*.72);
  c=mix(c,vec3(1.),uHit*.8); c=mix(c,vec3(1.,.62,.24),uShield*step(.5,fr));
  gl_FragColor=vec4(haze(c,E,dist,.8*(1.-em*.5)),1.);
}`;
const IV = `
attribute vec3 aS; attribute float aB; uniform mat4 uB[${NB}]; uniform vec2 uRes; uniform float uPx,uW; varying vec3 vW;
void main(){ mat4 b=uB[int(aB+.5)]; vec4 w=b*vec4(position,1.); vW=w.xyz; vec3 n=normalize(mat3(b)*aS); float dist=length(w.xyz-cameraPosition); vec4 c=projectionMatrix*viewMatrix*w; vec2 e=(projectionMatrix*viewMatrix*vec4(n,0.)).xy; c.xy+=normalize(e+1e-5)*uW*uPx*clamp(18./dist,.32,1.1)*2./uRes*c.w; c.z+=.0006*c.w; gl_Position=c; }`;
const IF = `varying vec3 vW; uniform float uFog,uGhost; uniform vec3 uInk; ${SKY}${HAZE.replace('#ifdef LITE', '#ifdef NEVER')}${DOTS} void main(){ if(uGhost>0.&&dots(gl_FragCoord.xy)<.5*uGhost) discard; vec3 E=vW-cameraPosition; gl_FragColor=vec4(haze(uInk,E,length(E),.8),1.); }`;
export function sledMats() {
  const B = { value: Array.from({ length: NB }, () => new THREE.Matrix4()) }, own = { uB: B, uHit: { value: 0 }, uGhost: { value: 0 }, uHeat: { value: 0 }, uShield: { value: 0 }, uIce: { value: 0 }, uFill: { value: .14 } };
  return { bones: B.value, u: own, body: new THREE.ShaderMaterial({ vertexShader: BV, fragmentShader: BF, uniforms: { ...U, ...own }, side: THREE.DoubleSide }), ink: new THREE.ShaderMaterial({ vertexShader: IV, fragmentShader: IF, uniforms: { ...U, ...own, uW: { value: 3.1 }, uInk: { value: rgb(0x150B26) } }, side: THREE.BackSide }) };
}

// ---------- the road. aR: metres along, metres across, half width, curvature; aT: tube, lake ice ----------
const RV = `attribute vec4 aR; attribute vec2 aT; varying vec4 vR; varying vec3 vN,vW; varying vec2 vT; ${HAZEV} void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; vR=aR; vT=aT; hz(vW); gl_Position=projectionMatrix*viewMatrix*w; }`;
const RF = `
varying vec4 vR; varying vec3 vN,vW; varying vec2 vT; uniform float uFog; uniform sampler2D uNoise; ${SKY}${HAZE}${LIGHT}${HASH}
float line(float d,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(d)); }
void main(){
  float s=vR.x,x=vR.y,hw=vR.z,k=vR.w; vec3 E=vW-cameraPosition; float dist=length(E); vec3 D=E/dist,N=normalize(vN); bool under=dot(N,D)>0.; float ax=fwidth(x)*1.2+.012,as_=fwidth(s)*1.1+.02; vec3 sn=vec3(.965,.98,1.);
  if(under){ float rib=step(.84,fract(s/10.)),n=texture2D(uNoise,vec2(s*.03,x*.06)).r; vec3 c=mix(vec3(.40,.68,.92),vec3(.55,.82,.98),step(.5,n)); c=mix(c,vec3(.80,.95,1.),rib); if(vT.x>.5) c=mix(c,sn,step(.38+(n-.5)*.6,-N.y)); c*=band(-N,dots(gl_FragCoord.xy)); gl_FragColor=vec4(haze(c,E,dist,1.),1.); return; }
  float n1=texture2D(uNoise,vec2(x*.045,s*.012)).r,n2=texture2D(uNoise,vec2(x*.17,s*.03)).g,near=1.-smoothstep(.05,.3,ax),dd=dots(gl_FragCoord.xy),gz=pow(1.-abs(dot(N,D)),3.);
  vec3 red=vec3(.92,.14,.20),blue=vec3(.18,.42,.88),ye=vec3(1.,.70,.16),bk=vec3(.13,.09,.24),c;
  if(vT.x<.5){
    // packed snow, combed lengthways, with runner grooves and glassy patches
    c=mix(vec3(.80,.895,.985),vec3(.865,.94,1.),step(.5,n2)); c=mix(c,c*vec3(.93,.96,1.),step(.55,fract(x/1.05))*near*.8); float g1=line(x-sin(s*.013)*hw*.5-.7,.16,ax)+line(x-sin(s*.013)*hw*.5+.7,.16,ax),g2=line(x+sin(s*.009+2.)*hw*.6-.7,.14,ax)+line(x+sin(s*.009+2.)*hw*.6+.7,.14,ax); c=mix(c,vec3(.62,.75,.95),min(1.,g1+g2)*.75);
    vec3 pt=mix(vec3(.56,.84,.96),vec3(.92,1.,1.),step(.6,texture2D(uNoise,vec2(x*.3+s*.02,s*.11)).b)); c=mix(c,pt,step(.645,n1)); c=mix(c,vec3(.45,.66,.92),step(.632,n1)*step(n1,.645));
    float ic=vT.y; if(ic>.02){ // lake ice: deep and clear, white cracks at two sizes, skate scratches, the sky lying on it
      float d1=texture2D(uNoise,vW.xz*.011).r,ca=texture2D(uNoise,vW.xz*.019+.3).g,cb=texture2D(uNoise,vW.xz*.058+.7).b,sc=texture2D(uNoise,vec2(x*.9+s*.05,s*.021)).a; vec3 w=mix(vec3(.10,.46,.70),vec3(.20,.62,.82),step(.47,d1)); w=mix(w,vec3(.36,.77,.90),step(.57,d1)); float fa=fwidth(ca)*1.3,fb=fwidth(cb)*1.3; w=mix(w,vec3(.90,.99,1.),(1.-smoothstep(.004,.006+fa,abs(ca-.5)))*.95); w=mix(w,vec3(.72,.94,1.),(1.-smoothstep(.005,.008+fb,abs(cb-.52)))*.6*near); w=mix(w,vec3(.80,.97,1.),step(.665,sc)*.55*near); w=mix(w,vec3(.88,.90,1.),gz*.75); w+=.5*step(.93,dot(reflect(D,normalize(N+vec3((d1-.5)*.3,0.,(ca-.5)*.3))),uDisc)); 
      float bank=hw-2.2+(n2-.5)*3.; w=mix(w,sn,step(bank,abs(x))); w=mix(w,vec3(.45,.66,.92),line(abs(x)-bank,.12,ax)); c=mix(c,w,step(.5+(n2-.5)*.9,ic)); }
    float dash=smoothstep(0.,as_/9.,fract(s/18.))*(1.-smoothstep(.42,.42+as_/18.,fract(s/18.))); c=mix(c,blue,(line(x-hw*.34,.15,ax)+line(x+hw*.34,.15,ax))*dash*.8*(1.-ic));
    float kk=abs(k),bend=smoothstep(.0011,.0016,kk)*(1.-ic),kb=step(hw-1.25,abs(x)),st=smoothstep(.5-as_/5.,.5+as_/5.,abs(fract(s/5.+x*.16*sign(x))-.5)*2.); c=mix(c,mix(mix(vec3(.45,.72,.96),red,step(.5,bend)),vec3(1.),st),kb*step(ic,.5)); c=mix(c,bk,line(abs(x)-hw+1.25,.07,ax)*step(ic,.5));
    if(kk>.0016&&ic<.5){ float cx=x*-sign(k); float u=fract((s+abs(cx-hw*.62)*1.5)/15.); float on=step(hw*.42,cx)*step(cx,hw*.82)*step(u,.3),run=.5+.5*step(.5,fract(s/66.-uTime*2.2)); c=mix(c,red,on*smoothstep(.0016,.0026,kk)*run*.85); }
  } else { // inside the ice tunnel: glassy rings, light slots, a snow floor with arrows, a candy line on the ceiling
    float a=x/hw*3.14159,seg=fract(s/20.); vec3 r=mix(vec3(.28,.62,.90),vec3(.42,.78,.97),step(.5,h1(floor(s/20.)+floor((a+3.2)/.785)*5.))); r=mix(r,vec3(.68,.93,1.),step(.6,n1)); float ck=texture2D(uNoise,vec2(a*.6,s*.02)).g; r=mix(r,vec3(.93,1.,1.),(1.-smoothstep(.004,.008+fwidth(ck),abs(ck-.5)))*.8); r*=.80+.28*step(dd*.6,.5+.5*cos(a+2.6)); c=r; c=mix(c,vec3(.95,.99,1.),step(.93,seg)); float sl=step(.42,seg)*step(seg,.5)*step(.62,abs(cos(a*3.))); c=mix(c,mix(vec3(1.,.80,.42),vec3(1.,.55,.78),step(.5,h1(floor(s/20.)))),sl);
    c=mix(c,mix(vec3(.80,.90,.99),vec3(.88,.95,1.),step(.5,n2)),step(abs(a),.5)); c=mix(c,blue,line(abs(a)-.5,.016,ax*.12)*.9); float ch=step(fract((s+abs(a)*15.)/26.),.24)*step(abs(a),.34); c=mix(c,mix(ye,red,step(.5,fract(s/78.-uTime*2.2))),ch*.9); c=mix(c,mix(red,vec3(1.),step(.5,fract(s/6.))),step(3.0,abs(a))); }
  float sd=min(s,${L}.-s); if(sd<3.4){ float ck=mod(floor(x/1.7)+floor((s+10.2)/1.7),2.); c=mix(bk,vec3(1.),ck); }
  if(vT.x<.5) c*=mix(uShd,uLit,clamp(step(.04,dot(N,uSun))*.88+step(dd,.5*smoothstep(-.5,.06,dot(N,uSun)))*.3+.12,0.,1.)); 
  gl_FragColor=vec4(haze(c,E,dist,.85),1.);
}`;
export const roadMat = () => new THREE.ShaderMaterial({ defines: { ...LITE }, vertexShader: RV, fragmentShader: RF, side: THREE.DoubleSide, uniforms: { ...U } });

// ---------- paint on the road. aP: u, v, kind, phase; v runs forwards ----------
// Kinds: 0 ice rail, 2 speed pad, 3 wind arrows, 4 candy stripes, 5 safe lane arrows, 6 ramp arrows, 7 snow dust
const PV = `attribute vec4 aP; varying vec4 vP; varying vec3 vW; ${HAZEV} void main(){ vP=aP; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; hz(vW); gl_Position=projectionMatrix*viewMatrix*w; }`;
const PF = `
varying vec4 vP; varying vec3 vW; uniform float uFog; uniform sampler2D uNoise; ${SKY}${HAZE}
void main(){ float u=vP.x,v=vP.y; int k=int(vP.z+.5); vec3 c; vec3 wh=vec3(1.),ye=vec3(1.,.80,.20),og=vec3(1.,.47,.10),bk=vec3(.13,.09,.24),rd=vec3(.92,.14,.20);
  if(k==0){ float n=texture2D(uNoise,vec2(u*.02,v*.12)).r; c=mix(vec3(.36,.72,.95),vec3(.60,.90,1.),step(.5,n+(v-.5)*.35)); c=mix(c,wh,step(.62,texture2D(uNoise,vec2(u*.06+v*.1,v*.3)).g)); c=mix(c,vec3(.16,.34,.72),step(v,.1)); c=mix(c,vec3(.965,.98,1.),step(.78+.1*sin(u*1.3)+.06*sin(u*2.9),v)); }
  else if(k==2){ float e=min(min(u,1.-u)*5.4,min(v,1.-v)*15.); float ch=fract(v*3.+abs(u-.5)*1.5-uTime*2.6); c=mix(rd,mix(og,ye,step(.62,ch)),step(.4,ch)); c=mix(c,wh,step(e,.3)); c=mix(c,bk,step(e,.12)); }
  else if(k==3){ float q=fract(u*3.*vP.w-abs(fract(v*3.)-.5)*.5*vP.w-uTime*1.7); if(q>.3||abs(fract(v*3.)-.5)>.36) discard; c=vec3(.36,.60,.96); }
  else if(k==4){ float st=step(.5,fract((u*vP.w+v*3.)*.5)); c=mix(wh,rd,st); c=mix(c,bk,step(min(v,1.-v),.05)); }
  else if(k==5){ float q=v*3.+abs(u-.5)*1.1-uTime*1.8; if(fract(q)<.55) discard; c=vec3(.10,.62,.40); }
  else if(k==6){ float ch=fract(v*6.+abs(u-.5)*1.5-uTime*1.8); c=mix(og,ye,step(.5,ch)); c=mix(c,bk,step(min(min(u,1.-u)*4.,min(v,1.-v)*60.),.16)); }
  else { float n=texture2D(uNoise,vec2(u*.7,v*.5)+vP.w).r; float e=min(min(u,1.-u)*3.,min(v,1.-v)*2.); if(n*.6+e*.6<.42) discard; c=vec3(.97,.985,1.); }
  vec3 E=vW-cameraPosition; gl_FragColor=vec4(haze(c,E,length(E),.5),1.); }`;
export const paintMat = () => new THREE.ShaderMaterial({ defines: { ...LITE }, vertexShader: PV, fragmentShader: PF, side: THREE.DoubleSide, uniforms: { ...U }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

// ---------- sea of clouds: three flat tones with a lavender shadow side, slowly drifting ----------
const SV = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const SF = `
varying vec3 vW; uniform float uFog; uniform sampler2D uNoise; ${SKY}${HAZE.replace('#ifdef LITE', '#ifdef NEVER')}${DOTS}
float cl(vec2 p){ return texture2D(uNoise,p*.0009+vec2(uTime*.0006,0.)).r*.55+texture2D(uNoise,p*.0031-vec2(uTime*.001,uTime*.0004)).g*.31+texture2D(uNoise,p*.011).b*.14; }
void main(){ vec3 E=vW-cameraPosition; float dist=length(E),f=1.-smoothstep(300.,1500.,dist); vec2 p=vW.xz; float h=cl(p),lo=cl(p+vec2(26.,20.)),dd=dots(gl_FragCoord.xy); float j=(step(dd,.33)-.5)*.02*f;
  vec3 c=mix(vec3(.62,.72,.96),vec3(.78,.86,1.),smoothstep(.42,.424,h+j)); c=mix(c,vec3(.93,.96,1.),smoothstep(.50,.504,h+j)); c=mix(c,vec3(1.,1.,1.),smoothstep(.57,.574,h+j)); c=mix(c,c*vec3(.84,.83,.98),step(.035,lo-h+j)*.9); float w=fwidth(h)*1.2+.0012; c=mix(c,vec3(.45,.50,.84),((1.-smoothstep(w*.6,w*1.5,abs(h-.422)))+(1.-smoothstep(w*.6,w*1.5,abs(h-.572))))*.55*f);
  gl_FragColor=vec4(haze(c,E,dist,.9),1.); }`;
export const floorMat = () => new THREE.ShaderMaterial({ vertexShader: SV, fragmentShader: SF, uniforms: { ...U } });

// ---------- sky dome: flat comic sun with rays, soft aurora, round clouds, two rows of white peaks ----------
const KV = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
const KF = `
varying vec3 vD; uniform sampler2D uNoise; ${SKY}${HASH}${DOTS}
float peak(float a,float m,float fi,out float cap){ float i0=floor(a),f=a-i0,best=0.; cap=0.; for(int j=-1;j<2;j++){ float ci=mod(i0+float(j),m),h=.035+.10*h1(ci*1.7+fi*31.)*h1(ci*3.1+fi*7.),w=.75+.45*h1(ci+fi*3.); float t=h*(1.-abs(f-.5-float(j)-(h1(ci*5.)-.5)*.5)/w); if(t>best){ best=t; cap=h; } } return best; }
void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float az=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.)),A=az/6.2831853,dd=dots(gl_FragCoord.xy);
  c=mix(c,c*.94,step(dd,.5*smoothstep(.12,.9,el))*.7);
  for(int i=0;i<2;i++){ float fi=float(i); float ba=.36+fi*.2+.09*sin(az*2.+fi*2.1+uTime*.03)+.05*sin(az*5.+fi+uTime*.05),h=(el-ba)/(.34+.1*fi); float ray=texture2D(uNoise,vec2(A*(5.+fi*2.)+uTime*.0025,.2+fi*.3+h*.03)).r*.7+texture2D(uNoise,vec2(A*(21.+fi*4.)-uTime*.004,.6)).g*.3; float al=smoothstep(0.,.05,h)*smoothstep(1.,.05,h)*smoothstep(.36,.66,ray)*smoothstep(-.4,.5,.6-dot(d,uDisc)); c=mix(c,mix(vec3(.45,1.,.80),vec3(.86,.50,1.),smoothstep(.05,.7,h)),al*.62); }
  float sd=acos(clamp(dot(d,uDisc),-1.,1.))/.092; c=mix(c,c+vec3(.14,.11,.06),step(sd,1.85)*step(dd,.6*(1.85-sd))); c=mix(c,vec3(1.,.88,.52),step(sd,1.22)); c=mix(c,vec3(1.,.985,.88),step(sd,1.)); float ra=atan(d.y-uDisc.y,dot(d,normalize(cross(uDisc,vec3(0.,1.,0.)))));
  c=mix(c,c+vec3(.10,.08,.04),step(1.85,sd)*step(sd,4.4)*step(.5,fract(ra*14./6.2831853+uTime*.01))*(1.-smoothstep(1.85,4.4,sd)));
  for(int i=0;i<3;i++){ float fi=float(i); vec2 p=vec2(A*(2.+fi)+uTime*(.0014+.0007*fi)+fi*.37,el*(1.25+fi*.34)+fi*.21); float n=texture2D(uNoise,p).r*.70+texture2D(uNoise,p*3.+.3).g*.245+texture2D(uNoise,p*7.).b*.055; float ce=.40-fi*.12,bnd=1.-smoothstep(.0,.16-fi*.025,abs(el-ce)); float v=n*.8+bnd*.2-smoothstep(.55,.85,el)*.3; float lo=texture2D(uNoise,p-vec2(0.,.03)).r*.70+texture2D(uNoise,p*3.+vec2(.3,.21)).g*.245+.0275; float e=smoothstep(.640,.645,v); vec3 cc=mix(vec3(1.,.985,.97),vec3(.78,.80,.98),step(.0,lo*.8+bnd*.2-.655+(step(dd,.3)-.5)*.03)); cc=mix(vec3(.36,.42,.78),cc,smoothstep(.650,.654,v)); c=mix(c,cc,e*(.96-fi*.1)); }
  for(int i=0;i<2;i++){ float fi=float(i),m=fi<.5?46.:30.,cap; float a=A*m+m*.5,ht=peak(a,m,fi,cap)*(fi<.5?1.25:1.); float n=texture2D(uNoise,vec2(A*24.,el*3.+fi*.4)).r; float in_=step(el,ht)*step(-.08,el); vec3 bc=mix(vec3(.62,.70,.95),vec3(.50,.58,.92),fi); float snw=step(cap*(.42+.5*(n-.3)),el); bc=mix(bc,mix(vec3(1.),vec3(.84,.86,1.),step(.52,fract(a*1.7+n*.6))),snw); bc=mix(bc,vec3(.30,.33,.66),step(ht-.0032-.0012*fi,el)); bc=mix(bc,skyBase(normalize(vec3(d.x,.02,d.z))),.5-fi*.24); c=mix(c,bc,in_); }
  gl_FragColor=vec4(c,1.); }`;
// The same sky painted once into a wide picture, for tablets and phones: row v holds the height .55v+.45v*v, so the horizon gets most of the rows.
const SKT = new THREE.WebGLRenderTarget(4096, 1024, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
let bk; export function bakeSky(rn, only) { // only: just hand the shader to the driver
  if (!bk) { SKT.setSize(Math.min(4096, rn.capabilities.maxTextureSize), 1024); const m = new THREE.ShaderMaterial({ uniforms: { ...U, uDot: { value: 5 } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: KF.replace('varying vec3 vD;', 'varying vec2 vU;').replace('vec3 d=normalize(vD);', 'float A_=(vU.x-.5)*6.2831853,B=-.06+1.6308*(.55*vU.y+.45*vU.y*vU.y); vec3 d=vec3(sin(A_)*cos(B),sin(B),-cos(A_)*cos(B));') }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; bk = new THREE.Scene(); bk.add(q); }
  const old = rn.getRenderTarget(), c = new THREE.Camera(); rn.setRenderTarget(SKT); if (only) rn.compile(bk, c); else rn.render(bk, c); rn.setRenderTarget(old);
}
export const skyMatLite = () => new THREE.ShaderMaterial({ vertexShader: KV, side: THREE.BackSide, depthWrite: false, uniforms: { uSkyT: { value: SKT.texture } }, fragmentShader: `varying vec3 vD; uniform sampler2D uSkyT; void main(){ vec3 d=normalize(vD); float t=clamp((asin(clamp(d.y,-1.,1.))+.06)/1.6308,0.,1.); gl_FragColor=vec4(texture2D(uSkyT,vec2(atan(d.x,-d.z)/6.2831853+.5,(-.55+sqrt(.3025+1.8*t))/.9)).rgb,1.); }` });
export const skyMat = () => new THREE.ShaderMaterial({ vertexShader: KV, fragmentShader: KF, uniforms: { ...U }, side: THREE.BackSide, depthWrite: false });

// ---------- cloud balls round the feet of the spires. aA: x y z, phase; aZ: size, flatness ----------
export const puffMat = () => new THREE.ShaderMaterial({ defines: { ...LITE }, uniforms: { ...U }, vertexShader: `attribute vec4 aA; attribute vec2 aZ; uniform float uTime; varying vec3 vN,vP; ${HAZEV.replace('uniform float uTime;', '')} varying vec3 vW; void main(){ vec3 b=aA.xyz+vec3(sin(uTime*.11+aA.w*9.)*4.,sin(uTime*.23+aA.w*20.)*1.4,cos(uTime*.09+aA.w*7.)*4.); vN=normalize(position*vec3(1.,1./aZ.y,1.)); vW=b+position*aZ.x*vec3(1.,aZ.y,1.); hz(vW); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: `varying vec3 vN,vW; uniform float uFog; ${SKY}${HAZE}${LIGHT} void main(){ vec3 N=normalize(vN),E=vW-cameraPosition; float dist=length(E); vec3 c=vec3(1.)*band(N,dots(gl_FragCoord.xy)); c=mix(c,vec3(.80,.87,1.),smoothstep(26.,-6.,vW.y)*.8); float fr=dot(N,-E/dist); c=mix(vec3(.50,.54,.86),c,smoothstep(.16,.24,fr)); gl_FragColor=vec4(haze(c,E,dist,1.),1.); }` });
// ---------- snow devil: a funnel cut out of noise ----------
export const vortMat = () => new THREE.ShaderMaterial({ uniforms: { ...U, uPh: { value: 0 }, uIn: { value: 0 } }, side: THREE.DoubleSide, vertexShader: `uniform float uTime,uPh,uIn; varying vec2 vU; varying vec3 vW; void main(){ vU=uv; float h=uv.y; float r=(1.0+3.1*h*h+.35*sin(h*9.+uTime*5.))*(1.-uIn*.45); vec3 p=vec3(position.x*r+sin(h*4.+uTime*3.+uPh)*h*.9,h*11.5,position.z*r+cos(h*4.+uTime*3.+uPh)*h*.9); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float uFog,uIn; uniform sampler2D uNoise; ${SKY}${HAZE.replace('#ifdef LITE', '#ifdef NEVER')} void main(){ float n=texture2D(uNoise,vec2(vU.x*2.+vU.y*.9-uTime*(1.1+uIn*.5),vU.y*.8-uTime*.55)).r; float t=n+.16-vU.y*.42+uIn*.06; if(t<.36) discard; vec3 c=t<.41?vec3(.22,.26,.60):t<.52?vec3(.52,.70,.98):t<.64?vec3(.80,.92,1.):vec3(1.); vec3 E=vW-cameraPosition; gl_FragColor=vec4(haze(c,E,length(E),.5),1.); }` });
// ---------- falling snow: one box of flakes that wraps round the camera, every flake smeared by its own speed past the lens ----------
export const snowMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uCV: { value: V() }, uWind: { value: V() }, uDen: { value: .4 }, uBox: { value: 46 }, uGo: { value: V() } }, vertexShader: `
attribute vec4 aA; uniform vec3 uCV,uGo; uniform vec2 uRes; uniform float uTime,uDen,uBox,uPx; varying vec2 vQ; varying float vA;
void main(){ vQ=position.xy*2.; vec3 b=aA.xyz*uBox*2.+uGo+vec3(sin(uTime*.9+aA.w*40.),0.,cos(uTime*.7+aA.w*31.))*.7; vec3 p=mod(b-cameraPosition,uBox*2.)-uBox; float on=step(aA.w,uDen),l=length(p); vec3 w=cameraPosition+p; vec4 a=projectionMatrix*viewMatrix*vec4(w,1.),z=projectionMatrix*viewMatrix*vec4(w+uCV*.011,1.); if(a.w<.4||z.w<.4) on=0.; vec2 A=a.xy/a.w*uRes,Z=z.xy/z.w*uRes,d=Z-A; float ln=min(length(d),uRes.y*.16); d=ln>.5?normalize(d):vec2(1.,0.); float r=clamp((.05+.06*fract(aA.w*17.))*uRes.y*1.6/a.w,1.1*uPx,9.*uPx); vec2 o=d*(position.x*2.*r+(position.x+.5)*ln)+vec2(-d.y,d.x)*position.y*2.*r; vA=on*(1.-smoothstep(uBox*.7,uBox,l))*smoothstep(1.2,4.,l)*clamp(1.4*r/(r+ln*.22),.25,1.); gl_Position=vec4((A+o)/uRes*a.w,a.z,a.w)*max(on,.0001); }`,
  fragmentShader: 'varying vec2 vQ; varying float vA; void main(){ float r=max(abs(vQ.x)*.0,abs(vQ.y)); float a=(1.-smoothstep(.55,1.,r))*(1.-smoothstep(.8,1.,abs(vQ.x)))*vA; if(a<.02) discard; gl_FragColor=vec4(1.,1.,1.,a*.9); }' });
// ---------- see-through ice: the cube round a frozen sled and the frost wave ----------
export const iceMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uA: { value: 1 } }, vertexShader: 'varying vec3 vN,vW,vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vP=position; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec3 vN,vW,vP; uniform sampler2D uNoise; uniform float uA; uniform vec3 uSun; ${DOTS} void main(){ vec3 N=normalize(vN),D=normalize(vW-cameraPosition); float n=texture2D(uNoise,vP.xy*.22+vP.z*.17).r,fr=1.-abs(dot(N,D)); vec3 c=mix(vec3(.50,.84,1.),vec3(.86,.98,1.),step(.52,n)); float a=.34+.3*step(.6,fr+(n-.5)*.4); float st=step(.9,fract((vP.x+vP.y*1.2+vP.z)*.32+n*.3)); c=mix(c,vec3(1.),st); a=max(a,st*.85); gl_FragColor=vec4(c,a*uA); }` });
// ---------- splats of slush on the road, drawn as flat instances. instanceColor.r: age ----------
export const splatMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...U }, vertexShader: 'varying vec2 vQ; varying float vS; void main(){ vQ=position.xz*2.; vS=instanceMatrix[3].x; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 vQ; varying float vS; void main(){ float r=length(vQ),a=atan(vQ.y,vQ.x); float e=.62+.16*sin(a*5.+vS)+.12*sin(a*9.+vS*2.7)+.06*sin(a*14.+vS); if(r>e) discard; vec3 c=r>e-.09?vec3(.30,.44,.84):r>e-.3?vec3(.80,.90,1.):vec3(1.); gl_FragColor=vec4(c,1.); }' });

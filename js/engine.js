/* The engine draws exactly 262,144 points (2^18), always, on every slide.
   A scene is only an arrangement of them: a base texture (position), an aux texture
   (tone, size, glow, key), an optional extra texture, and a few lines of GLSL that move them.
   Going from one slide to the next never adds or removes a point. */
(() => {
  'use strict';
  const N = 262144, W = 512, H = 512;

  const GLSL_LIB = `
  #define PI 3.14159265
  #define TAU 6.2831853
  uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
  float h1(uint n){ return float(pcg(n))*(1.0/4294967295.0); }
  vec4 h4(uint n){ uint a=pcg(n), b=pcg(a), c=pcg(b), d=pcg(c); return vec4(a,b,c,d)*(1.0/4294967295.0); }
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  float ease(float x){ x=clamp(x,0.,1.); return x*x*x*(x*(x*6.-15.)+10.); }
  float easeOut(float x){ x=clamp(x,0.,1.); return 1.-pow(1.-x,3.); }
  float easeIn(float x){ x=clamp(x,0.,1.); return x*x*x; }
  vec3 abc(vec3 p){ return vec3(sin(p.z)+cos(p.y), sin(p.x)+cos(p.z), sin(p.y)+cos(p.x)); }
  vec3 flow(vec3 p){ vec3 v=abc(p*1.7); v+=.55*abc(p.yzx*3.3+1.7); v+=.3*abc(p.zxy*6.1+4.2); return v*.5; }
  // simplex noise, (C) 2011 Ashima Arts and Stefan Gustavson, MIT, full notice in CREDITS.txt
  vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
  vec4 perm(vec4 x){return m289(((x*34.)+10.)*x);} vec4 tis(vec4 r){return 1.79284291400159-.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
    vec3 i=floor(v+dot(v,C.yyy)), x0=v-i+dot(i,C.xxx), g=step(x0.yzx,x0.xyz), l=1.-g;
    vec3 i1=min(g.xyz,l.zxy), i2=max(g.xyz,l.zxy), x1=x0-i1+C.xxx, x2=x0-i2+C.yyy, x3=x0-D.yyy; i=m289(i);
    vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
    vec3 ns=.142857142857*D.wyz-D.xzx; vec4 j=p-49.*floor(p*ns.z*ns.z), x_=floor(j*ns.z), y_=floor(j-7.*x_);
    vec4 x=x_*ns.x+ns.yyyy, y=y_*ns.x+ns.yyyy, h=1.-abs(x)-abs(y), b0=vec4(x.xy,y.xy), b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.+1., s1=floor(b1)*2.+1., sh=-step(h,vec4(0.)), a0=b0.xzyw+s0.xzyw*sh.xxyy, a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x), p1=vec3(a0.zw,h.y), p2=vec3(a1.xy,h.z), p3=vec3(a1.zw,h.w);
    vec4 n=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=n.x;p1*=n.y;p2*=n.z;p3*=n.w;
    vec4 m=max(.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m;
    return 105.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
  float fbm(vec3 p){ return snoise(p)*.55+snoise(p*2.1+7.3)*.28+snoise(p*4.3+3.1)*.14; }
  vec4 ex1(highp sampler2D ex, float u){ // linear lookup in a 1024x1 float strip
    float x=clamp(u,0.,1.)*1023.; int i=int(floor(x)); return mix(texelFetch(ex,ivec2(i,0),0), texelFetch(ex,ivec2(min(i+1,1023),0),0), fract(x)); }
  `;

  /* Give every scene the index of its placement code; scenes with identical code share one. */
  function number(scenes) { const seen = new Map(); for (const s of scenes) { const g = s.glsl || ''; if (!seen.has(g)) seen.set(g, seen.size); s.fi = seen.get(g); } return [...seen.keys()]; }

  function buildVertex(code, bake) {
    const sig = 'vec4 p, vec4 a, float t, vec4 k0, vec4 k1, highp sampler2D ex, int id, vec4 h, inout vec3 q, inout float tone, inout float size, inout float glow';
    const fns = code.map((g, i) => `void sc${i}(${sig}){ ${g} }`).join('\n');
    const calls = code.map((g, i) => `${i ? 'else ' : ''}if(s==${i}) sc${i}(p,a,t,k0,k1,ex,id,h,q,tone,size,glow);`).join('\n');
    return `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  ${bake ? '#define BAKE' : ''}
  uniform sampler2D uPA,uAA,uXA,uPB,uAB,uXB;
  uniform int uSA,uSB,uBaked,uStyle;
  uniform int uYou,uPass; uniform vec2 uMark; // one point can be marked: it is left out of the first pass and drawn by itself, in orange, in the second
  uniform float uTA,uTB,uP,uSpread,uAmp,uHeat,uTime,uFlip;
  uniform vec4 uK0A,uK1A,uK0B,uK1B;
  uniform vec3 uPalA[6],uPalB[6];
  uniform vec3 uC;                  // where a transition implodes to, or dives into
  uniform vec3 uEye;
  uniform mat4 uV,uPr;
  uniform vec2 uRes; uniform vec4 uPtr; // pointer ndc xy, strength, aspect
  uniform float uSizeA,uSizeB,uFocus,uAperture,uGain;
  ${bake ? 'flat out vec4 oP; flat out vec4 oC;' : 'out vec3 vC; out float vS; out float vK;'}
  ${GLSL_LIB}
  ${fns}
  void run(int s, ${sig}){ ${calls} }
  vec3 pal(vec3 P[6], float x){ x=clamp(x,0.,4.999); int i=int(x); float f=x-float(i); return mix(P[i],P[i+1],f); }
  void main(){
    int id=uPass==1?uYou:gl_VertexID; ivec2 uv=ivec2(id&511,id>>9); vec4 h=h4(uint(id)+77u);
    vec3 q=vec3(0.), c=vec3(1.); float size=1., glow=1., soot=0.;
    { vec4 p=texelFetch(uPA,uv,0), a=texelFetch(uAA,uv,0);
      if(uBaked==1){ q=p.xyz; size=abs(p.w); soot=p.w<0.?1.:0.; c=a.rgb; glow=a.a; }
      else { q=p.xyz; float tone=a.x; size=a.y; glow=a.z; run(uSA,p,a,uTA,uK0A,uK1A,uXA,id,h,q,tone,size,glow); size*=uSizeA; soot=tone<-.5?1.:0.; c=pal(uPalA,tone); } }
    if(uP>0.){
      vec4 p=texelFetch(uPB,uv,0), a=texelFetch(uAB,uv,0);
      vec3 qb=p.xyz; float toneB=a.x, sizeB=a.y, glowB=a.z; run(uSB,p,a,uTB,uK0B,uK1B,uXB,id,h,qb,toneB,sizeB,glowB); sizeB*=uSizeB;
      vec3 cb=pal(uPalB,toneB); float sootB=toneB<-.5?1.:0.;
      vec3 qa=q; float d=h.x;
      if(uStyle==4) d=clamp(qa.x*.22+.5,0.,1.)*.8+h.x*.2;
      else if(uStyle==6) d=clamp(.5-qa.y*.3,0.,1.)*.6+h.x*.4;
      else if(uStyle==7) d=clamp(length(qa)*.45,0.,1.)*.75+h.x*.25;
      else if(uStyle==9) d=clamp(-qa.x*.22+.5,0.,1.)*.8+h.x*.2;
      float k=clamp(uP*(1.+uSpread)-d*uSpread,0.,1.), e=ease(k), arc=sin(PI*e);
      vec3 mid=mix(qa,qb,e);
      if(uStyle==1){ // implode to a point, hold, burst
        float g=1.-pow(1.-clamp(uP/.40,0.,1.),2.2); float b=clamp((uP-.47)/.53,0.,1.);
        vec3 dir=normalize(h.yzw-.5+1e-4); float r=(1.-easeIn(g));
        vec3 qi=uC+(qa-uC)*r; qi.xz=uC.xz+rot(g*g*5.*(.4+h.x))*(qi.xz-uC.xz); qi+=dir*.006;
        float bb=1.-pow(1.-b,3.2-h.x*1.4); vec3 far=uC+dir*(1.2+2.6*h.x*h.x)*sin(PI*pow(bb,.6))*.9;
        mid=uP<.47?qi:mix(uC+dir*.006,qb,bb)+(far-uC)*(1.-bb); e=smoothstep(.44,.6,uP); arc=0.;
      } else if(uStyle==2){ // dive into A until B fills the view
        vec3 A=uC+(qa-uC)*exp(4.2*e), B=qb*mix(.03,1.,ease(clamp(e*1.15,0.,1.)));
        mid=mix(A,B,smoothstep(.30,.72,e)); arc*=.25;
      } else if(uStyle==3){ // pull out: A shrinks to a grain, B arrives from beyond the frame
        vec3 A=uC+(qa-uC)*exp(-3.6*e), B=qb*exp(2.0*(1.-e));
        mid=mix(A,B,smoothstep(.22,.80,e)); arc*=.25;
      } else if(uStyle==5){ // swirl about the vertical
        float w=arc*(2.2+h.y*1.2); mid.xz=rot(w)*mid.xz; mid.y+=arc*(h.z-.5)*.5;
      } else if(uStyle==6){ // fall out of A, rain into B
        mid=mix(vec3(qa.x,qa.y-2.6*k*k,qa.z),vec3(qb.x,qb.y+2.6*(1.-k)*(1.-k),qb.z),smoothstep(.42,.58,k)); arc*=.3;
      } else if(uStyle==7){ // shock front from the middle
        mid+=normalize(qa+1e-4)*arc*(.5+.5*h.y);
      }
      mid+=flow(mid*.55+vec3(0.,0.,uTime*.12)+h.x*.35)*uAmp*arc*(.35+h.y);
      q=mid; size=mix(size,sizeB,e); glow=mix(glow,glowB,e)*(1.+uHeat*arc); c=mix(c,cb,uFlip<0.?e:uFlip); soot=mix(soot,sootB,e);
    }
  #ifdef BAKE
    oP=vec4(q,soot>.5?-size:size); oC=vec4(c,glow);
    gl_Position=vec4((vec2(uv)+.5)/256.-1.,0.,1.); gl_PointSize=1.;
  #else
    vec4 v=uV*vec4(q,1.); vec4 g=uPr*v; float dist=max(-v.z,.02);
    if(uPtr.z>0. && g.w>0.){ vec2 n=g.xy/g.w-uPtr.xy; n.x*=uPtr.w; float m=exp(-dot(n,n)*26.)*uPtr.z; vec2 dv=normalize(n+1e-4)*m*.11; dv.x/=uPtr.w; g.xy+=dv*g.w; }
    float px=size*.0036*uPr[1][1]*uRes.y*.5/dist;
    float coc=abs(1./uFocus-1./dist)*uAperture*uRes.y; float s=sqrt(px*px+coc*coc);
    float al=(px*px)/(s*s); float lim=uRes.y*.045; s=min(s,lim);
    float mn=max(1.15,uRes.y/900.); if(s<mn){ al*=(s*s)/(mn*mn); s=mn; }
    al*=smoothstep(.05,.35,dist);
    gl_Position=g; gl_PointSize=(glow<=0.0005)?0.:s; if(glow<=0.0005) gl_Position=vec4(2.,2.,2.,1.);
    vC=c*glow*al*uGain*(1.-soot); vK=soot*glow*al; vS=s;
    if(id==uYou && uMark.x>.004){ if(uPass==0){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; } else { float R=max(uRes.y,uRes.x*.6)*(.0056+.0012*uMark.y); gl_Position=g; gl_PointSize=R*8.; vC=vec3(uMark,R); vS=-1.; } }
  #endif
  }`;
  }

  const FRAG_PT = `#version 300 es
  precision highp float; in vec3 vC; in float vS; in float vK; out vec4 o;
  void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q);
    if(vS<0.){ float R=vC.z, d=sqrt(r)*R*4., k=max(max(1.-smoothstep(R-.8,R+.8,d), .34*exp(-d*d/(R*R*2.4))), vC.y*(1.-smoothstep(.10,.24,abs(d/R-2.7)))), plate=vC.y*.72*(1.-smoothstep(2.5,3.9,d/R)); o=vec4(vec3(1.,.42,.10)*k,max(k,plate))*vC.x; if(o.a<.003) discard; return; }
    float e=max(.12,1.6/vS); float m=vS<2.2?1.:1.-smoothstep(1.-e,1.,sqrt(r)); if(m<=0.) discard; o=vec4(vC*m,vK*m); }`;
  const FRAG_BAKE = `#version 300 es
  precision highp float; flat in vec4 oP; flat in vec4 oC; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ a=oP; b=oC; }`;
  const VERT_FS = `#version 300 es
  out vec2 u; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); u=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
  const FRAG_DOWN = `#version 300 es
  precision highp float; in vec2 u; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
  void main(){ vec3 c=texture(uT,u).rgb*4.; c+=texture(uT,u+uPx*vec2(-1.,-1.)).rgb+texture(uT,u+uPx*vec2(1.,-1.)).rgb+texture(uT,u+uPx*vec2(-1.,1.)).rgb+texture(uT,u+uPx*vec2(1.,1.)).rgb; o=vec4(min(c/8.,vec3(60.)),1.); }`;
  const FRAG_UP = `#version 300 es
  precision highp float; in vec2 u; out vec4 o; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uW;
  void main(){ vec3 c=vec3(0.); c+=texture(uT,u+uPx*vec2(-2.,0.)).rgb+texture(uT,u+uPx*vec2(2.,0.)).rgb+texture(uT,u+uPx*vec2(0.,-2.)).rgb+texture(uT,u+uPx*vec2(0.,2.)).rgb;
    c+=2.*(texture(uT,u+uPx*vec2(-1.,1.)).rgb+texture(uT,u+uPx*vec2(1.,1.)).rgb+texture(uT,u+uPx*vec2(1.,-1.)).rgb+texture(uT,u+uPx*vec2(-1.,-1.)).rgb); o=vec4(texture(uB,u).rgb+c/12.*uW,1.); }`;
  const FRAG_COMP = `#version 300 es
  precision highp float; in vec2 u; out vec4 o; uniform sampler2D uT,uB; uniform vec3 uBg,uBg2; uniform vec4 uLook; uniform float uInk,uTime,uFlash; uniform vec2 uCtr,uRes; uniform float uVig; uniform vec4 uQ[10]; uniform float uQs[10];
  float hush(vec2 p){ float m=1., a=uRes.x/uRes.y, near=46.*max(1.,pow(1./a,2.6)); for(int i=0;i<10;i++){ float s=uQs[i]; if(s<.004) continue; vec2 e=max(abs(p-uQ[i].xy)-uQ[i].zw,0.)*vec2(a,1.); m*=1.-s*exp(-dot(e,e)*(i<6?near:max(near,190.))); } return .02+.98*m; } // quieter behind words
  float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 enc(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
  void main(){
    float qz=hush(u); vec4 E4=texture(uT,u); E4*=qz/(1.+.9*(1.-qz)*(1.-qz)*E4); vec3 E=E4.rgb, B=texture(uB,u).rgb*qz;
    vec2 d=(u-uCtr)*vec2(uRes.x/uRes.y,1.); float rr=length(d);
    vec3 bg=mix(uBg2,uBg,smoothstep(0.,1.05,rr));
    vec3 L=(E+B*uLook.y)*uLook.x; vec3 light=bg+(1.-bg)*(1.-exp(-L));
    float fl=uFlash; vec3 ink=mix(bg,vec3(1.),fl)*exp(-(E*uLook.z+B*uLook.w)*(1.-fl)); // a flash burns ink away and drowns light
    vec3 c=mix(mix(light,vec3(1.),fl),ink,uInk); c*=exp(-E4.a*2.2*(1.-fl));
    c*=1.-uVig*(1.-fl)*smoothstep(.35,1.25,length((u-.5)*vec2(1.25,1.)));
    vec3 s=enc(c); float g=hs(gl_FragCoord.xy+fract(uTime)*vec2(61.,37.))-.5; s+=g*(1.6/255.+.012*(1.-uInk)*(1.-smoothstep(0.,.5,dot(s,vec3(.33)))));
    o=vec4(s,1.); }`;

  const NOQ = new Float32Array(40), NOS = new Float32Array(10);
  const lin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  const hex = h => { const n = parseInt(h.slice(1), 16); return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; };
  const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };

  function lookAt(e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function perspective(fov, asp, sx, sy) {
    const f = 1 / Math.tan(fov * Math.PI / 360), n = .02, r = 60;
    return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]);
  }

  function create(canvas, scenes, opts = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float')) return null;
    gl.getExtension('OES_texture_float_linear');
    const par = gl.getExtension('KHR_parallel_shader_compile');

    function program(vs, fs) {
      const p = gl.createProgram(), mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; };
      const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
      return { p, a, b, u: {}, vs };
    }
    function finish(o) {
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
        const log = (gl.getShaderInfoLog(o.a) || '') + (gl.getShaderInfoLog(o.b) || '') + (gl.getProgramInfoLog(o.p) || '');
        const m = /0:(\d+)/.exec(log); const near = m ? '\n>> ' + o.vs.split('\n').slice(Math.max(0, m[1] - 3), +m[1] + 1).join('\n>> ') : '';
        throw new Error('shader: ' + log.slice(0, 900) + near.slice(0, 1200));
      }
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(o.p, i); o.u[q.name.replace('[0]', '')] = gl.getUniformLocation(o.p, q.name); }
      return o;
    }
    const code = number(scenes), PR = {
      pts: program(buildVertex(code, false), FRAG_PT), bake: program(buildVertex(code, true), FRAG_BAKE),
      down: program(VERT_FS, FRAG_DOWN), up: program(VERT_FS, FRAG_UP), comp: program(VERT_FS, FRAG_COMP),
    };
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);

    function tex(w, h, data, internal = gl.RGBA32F, type = gl.FLOAT, filter = gl.NEAREST) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, data || null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    const blank = tex(1024, 1, new Float32Array(4096));
    const bakes = [0, 1].map(() => {
      const p = tex(W, H, null), a = tex(W, H, null), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, a, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { p, a, f };
    });
    let bakeIx = 0;
    const cur = {};

    // render targets
    let rw = 0, rh = 0, hdr, chain = [];
    const mkT = (w, h) => { const t = tex(w, h, null, gl.RGBA16F, gl.HALF_FLOAT, gl.LINEAR), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const drop = o => { if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } };
    function size(w, h) {
      w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (w === rw && h === rh) return;
      rw = w; rh = h; canvas.width = w; canvas.height = h; drop(hdr); chain.forEach(o => { drop(o.d); drop(o.u); });
      hdr = mkT(w, h); chain = []; let cw = w, ch = h;
      for (let i = 0; i < 6; i++) { cw = Math.max(2, cw >> 1); ch = Math.max(2, ch >> 1); chain.push({ d: mkT(cw, ch), u: mkT(cw, ch) }); }
    }

    // arrangements on the GPU, by shape name
    const store = new Map();
    function upload(i, g) {
      const old = store.get(i); if (old) { gl.deleteTexture(old.p); gl.deleteTexture(old.a); if (old.x !== blank) gl.deleteTexture(old.x); }
      store.set(i, { p: tex(W, H, g.p), a: tex(W, H, g.a), x: g.x ? tex(g.xw || 1024, g.xh || 1, g.x) : blank, xw: g.xw || 1024, xh: g.xh || 1 });
    }
    function evict(keep) { for (const [i, o] of store) if (!keep.has(i)) { gl.deleteTexture(o.p); gl.deleteTexture(o.a); if (o.x !== blank) gl.deleteTexture(o.x); store.delete(i); } }
    function setExtra(i, data) { const o = store.get(i); if (!o || o.x === blank) return; gl.bindTexture(gl.TEXTURE_2D, o.x); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, o.xw, o.xh, gl.RGBA, gl.FLOAT, data); }

    const bindT = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); };
    const palCache = new Map();
    function palette(s) { const key = s.pal.join() + !!s.ink; if (!palCache.has(key)) { const o = []; for (let i = 0; i < 6; i++) { const c = hex(s.pal[Math.min(i, s.pal.length - 1)]); o.push(...(s.ink ? c.map(v => -Math.log(Math.max(.012, v))) : c)); } palCache.set(key, new Float32Array(o)); } return palCache.get(key); }

    function pointUniforms(pr, F) {
      const u = pr.u, A = F.a, B = F.b; gl.useProgram(pr.p);
      const sa = store.get(A.s.shape), sb = B ? store.get(B.s.shape) : null;
      bindT(0, F.baked ? F.baked.p : sa.p, u.uPA); bindT(1, F.baked ? F.baked.a : sa.a, u.uAA); bindT(2, sa ? sa.x : blank, u.uXA);
      bindT(3, sb ? sb.p : blank, u.uPB); bindT(4, sb ? sb.a : blank, u.uAB); bindT(5, sb ? sb.x : blank, u.uXB);
      gl.uniform1i(u.uSA, A.s.fi); gl.uniform1i(u.uSB, B ? B.s.fi : 0); gl.uniform1i(u.uBaked, F.baked ? 1 : 0); gl.uniform1i(u.uStyle, F.style | 0);
      gl.uniform1f(u.uTA, A.t); gl.uniform1f(u.uTB, B ? B.t : 0); gl.uniform1f(u.uP, B ? F.p : 0); gl.uniform1f(u.uSpread, F.spread); gl.uniform1f(u.uAmp, F.amp); gl.uniform1f(u.uHeat, F.heat); gl.uniform1f(u.uFlip, flip(F)); gl.uniform1f(u.uTime, F.time);
      gl.uniform4fv(u.uK0A, A.k0); gl.uniform4fv(u.uK1A, A.k1); gl.uniform4fv(u.uK0B, B ? B.k0 : A.k0); gl.uniform4fv(u.uK1B, B ? B.k1 : A.k1);
      gl.uniform3fv(u.uPalA, palette(A.s)); gl.uniform3fv(u.uPalB, palette((B || A).s)); gl.uniform3fv(u.uC, F.c || [0, 0, 0]); gl.uniform3fv(u.uEye, cur.eye || A.cam.eye);
      gl.uniform1i(u.uYou, F.you ? F.you.id : -1); gl.uniform1i(u.uPass, 0); gl.uniform2f(u.uMark, F.you ? F.you.on : 0, F.you ? F.you.ring : 0); gl.uniform1f(u.uSizeA, A.s.size || 1); gl.uniform1f(u.uSizeB, (B || A).s.size || 1);
    }
    /* Freeze the points exactly where they are, so a new transition can start from any moment of an old one. */
    function bake(F) {
      const o = bakes[bakeIx]; bakeIx ^= 1; pointUniforms(PR.bake, F);
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.drawArrays(gl.POINTS, 0, N); return o;
    }

    function look(s) {
      const L = Object.assign({ exposure: 1, bloom: .5, ink: 1, inkBloom: .12, vig: .25, focus: 3.2, aperture: 0, gain: 1 }, s.look);
      return { bg: hex(s.bg), bg2: hex(s.bg2 || s.bg), v: [L.exposure, L.bloom, L.ink, L.inkBloom], vig: s.ink ? 0 : L.vig, focus: L.focus, aperture: L.aperture, gain: L.gain, inkOn: s.ink ? 1 : 0, ctr: s.glowAt || [.5, .5] };
    }
    const mixLook = (a, b, m) => ({ bg: mix3(a.bg, b.bg, m), bg2: mix3(a.bg2, b.bg2, m), v: a.v.map((x, i) => mix(x, b.v[i], m)), vig: mix(a.vig, b.vig, m), focus: mix(a.focus, b.focus, m), aperture: mix(a.aperture, b.aperture, m), gain: mix(a.gain, b.gain, m), inkOn: mix(a.inkOn, b.inkOn, m), ctr: [mix(a.ctr[0], b.ctr[0], m), mix(a.ctr[1], b.ctr[1], m)] });
    const flip = F => { if (!F.b || (F.a.look ? F.a.look.inkOn > .5 : !!F.a.s.ink) === !!F.b.s.ink) return -1; return smooth((F.p - .43) / .14); };
    function render(F) {
      const asp = rw / rh, m = F.b ? smooth(F.style === 1 ? (F.p - .36) / .3 : (F.p - .12) / .76) : 0;
      const la = F.a.look || look(F.a.s), lk = F.b ? mixLook(la, look(F.b.s), m) : la, ca = F.a.cam, cb = F.b ? F.b.cam : ca;
      const ce = F.b ? smooth(F.style === 1 ? (F.p - .3) / .5 : F.p) : 0;
      const eye0 = mix3(ca.eye, cb.eye, ce), at = mix3(ca.at, cb.at, ce), fov = mix(ca.fov, cb.fov, ce), sx = mix(ca.sx, cb.sx, ce), sy = mix(ca.sy, cb.sy, ce);
      let eye = eye0; if (F.par) { const V0 = lookAt(eye0, at), d = Math.hypot(eye0[0] - at[0], eye0[1] - at[1], eye0[2] - at[2]); eye = eye0.map((v, i) => v + (V0[4 * i] * F.par[0] + V0[4 * i + 1] * F.par[1]) * d); }
      const V = lookAt(eye, at), P = perspective(fov, asp, sx, sy);
      { const f = flip(F); if (f >= 0) lk.inkOn = mix(la.inkOn, F.b.s.ink ? 1 : 0, f); } cur.look = lk; cur.cam = { eye: eye0, at, fov, sx, sy }; cur.V = V; cur.P = P; cur.asp = asp; cur.eye = eye;

      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, hdr.f); gl.viewport(0, 0, rw, rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      pointUniforms(PR.pts, F); const u = PR.pts.u;
      gl.uniformMatrix4fv(u.uV, false, V); gl.uniformMatrix4fv(u.uPr, false, P); gl.uniform2f(u.uRes, rw, rh);
      gl.uniform4f(u.uPtr, F.ptr[0], F.ptr[1], F.ptr[2], asp); gl.uniform1f(u.uFocus, lk.focus); gl.uniform1f(u.uAperture, lk.aperture); gl.uniform1f(u.uGain, lk.gain);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, N); gl.disable(gl.BLEND);

      // bloom
      gl.useProgram(PR.down.p); let src = hdr;
      for (const o of chain) { gl.bindFramebuffer(gl.FRAMEBUFFER, o.d.f); gl.viewport(0, 0, o.d.w, o.d.h); bindT(0, src.t, PR.down.u.uT); gl.uniform2f(PR.down.u.uPx, .5 / o.d.w, .5 / o.d.h); gl.drawArrays(gl.TRIANGLES, 0, 3); src = o.d; }
      gl.useProgram(PR.up.p); let low = chain[chain.length - 1].d;
      for (let i = chain.length - 2; i >= 0; i--) { const o = chain[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, o.u.f); gl.viewport(0, 0, o.u.w, o.u.h); bindT(0, low.t, PR.up.u.uT); bindT(1, o.d.t, PR.up.u.uB); gl.uniform2f(PR.up.u.uPx, .5 / low.w, .5 / low.h); gl.uniform1f(PR.up.u.uW, .85); gl.drawArrays(gl.TRIANGLES, 0, 3); low = o.u; }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, rw, rh); gl.useProgram(PR.comp.p); const c = PR.comp.u;
      bindT(0, hdr.t, c.uT); bindT(1, low.t, c.uB);
      gl.uniform3fv(c.uBg, lk.bg); gl.uniform3fv(c.uBg2, lk.bg2); gl.uniform4fv(c.uLook, lk.v); gl.uniform1f(c.uInk, lk.inkOn); gl.uniform1f(c.uVig, lk.vig);
      gl.uniform1f(c.uTime, F.time); gl.uniform1f(c.uFlash, F.flash || 0); gl.uniform2fv(c.uCtr, lk.ctr); gl.uniform2f(c.uRes, rw, rh); gl.uniform4fv(c.uQ, F.hush ? F.hush.q : NOQ); gl.uniform1fv(c.uQs, F.hush ? F.hush.s : NOS);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (F.you && F.you.on > .004) { pointUniforms(PR.pts, F); gl.uniform1i(u.uPass, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, 1); gl.disable(gl.BLEND); }
    }
    /* World position to CSS fraction of the canvas, for pinning words to points. */
    function project(p) {
      const { V, P } = cur; if (!V) return null; const v = [0, 1, 2].map(r => V[r] * p[0] + V[4 + r] * p[1] + V[8 + r] * p[2] + V[12 + r]);
      const w = -v[2]; if (w <= 0) return null; return [((P[0] * v[0] + P[8] * v[2]) / w) * .5 + .5, .5 - ((P[5] * v[1] + P[9] * v[2]) / w) * .5, w];
    }
    async function ready() {
      if (par) while (![PR.pts, PR.bake].every(o => gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 12));
      Object.values(PR).forEach(finish);
    }
    return { gl, N, cur, size, upload, evict, setExtra, bake, render, project, ready, has: i => store.has(i), get w() { return rw; }, get h() { return rh; } };
  }

  self.ENGINE = { N, create };
})();

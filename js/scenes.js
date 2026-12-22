/* What each slide does with the points: GLSL that places them, a palette, a ground colour, a camera.
   In the GLSL: p and a are the point's two texels, t is seconds since the slide opened, k0/k1 are the
   slide's live controls, ex is its extra texture, id and h identify the point.
   It writes q (world position), tone (0..5 along pal), size and glow.
   ink:false = light on a dark ground (additive). ink:true = pigment on a bright ground (multiplied). */
(() => {
  'use strict';
  // eye, target, field of view, picture shift; then for tall screens: shift, distance (negative: do not back away for the narrow side), field of view
  const cam = (e, a, f, s = [0, 0], ps = [0, .28], pz = 1, pf = f, low = null) => ({ e, a, f, s, ps, pz, pf, low }); // s wide screens, ps tall ones, low a phone on its side

  self.SCENES = [
    { id: 'fireball', shape: 'fireball', bg: '#000000', ink: false, pal: ['#1a1613', '#5a534c', '#a39b92', '#e4dfd8', '#ffffff', '#ffffff'],
      k: { r: .92, boil: 1 }, k0: k => [k.r, k.boil, 0, 0], look: { exposure: 1.15, bloom: .55, vig: .2 },
      cam: cam([0, .05, 2.75], [0, 0, 0], 40, [.52, .04], [0, .30], 1.18),
      glsl: `
        float R=k0.x; vec3 d=p.xyz;
        if(p.w<9.){
          float n=fbm(d*2.0+vec3(0.,t*.045,2.)), m=snoise(d*7.5+n*2.6+vec3(t*.06)), g=snoise(d*21.+m);
          float hal=step(1.004,p.w); float rr=p.w*(1.+.05*n+.010*m);
          q=d*rr*R; float f=dot(normalize(d+.10*vec3(n,m,g)),normalize(uEye-q));
          float cell=smoothstep(-.55,.65,n*.8+m*.35); float front=smoothstep(-.03,.10,f);
          tone=1.1+3.0*cell+.5*g; tone+=2.2*pow(1.-clamp(f,0.,1.),4.);
          float lit=front*(.16+.70*cell*cell+.10*g+.55*pow(1.-clamp(f,0.,1.),5.));
          glow=mix(lit, .30*exp(-(p.w-1.)*16.), hal); size=mix(size,.9,hal); if(hal>.5) tone=2.6;
        } else { q=d*R*(1.+.02*sin(t*.4+a.w*6.)); tone=a.x; glow=a.z*.8; }` },

    { id: 'cosmos', shape: 'galaxy', bg: '#000000', bg2: '#04050a', ink: false, pal: ['#7fd6ff', '#ff7f9b', '#7489c4', '#c5d2f2', '#ffd9a6', '#ffffff'],
      k: { spin: .035, life: 0 }, k0: k => [0, k.spin, k.life, 0], look: { exposure: .95, bloom: .34, vig: .25 },
      cam: cam([.2, 1.55, 2.35], [0, -.06, 0], 42, [.26, .06], [0, .22], 1.15),
      glsl: `
        if(p.w>.5){ q=p.xyz; glow*=.7; }
        else { float th=p.y+t*k0.y; q=vec3(p.x*cos(th),p.z,p.x*sin(th)); glow*=.82+.30*sin(t*(.5+a.w*2.)+a.w*40.);
          if(k0.z>0.){ vec3 s=vec3(.78*cos(2.2+t*k0.y),0.,.78*sin(2.2+t*k0.y)); float w=k0.z*3.0, dd=length(q-s)+.10*snoise(q*5.)*min(1.,w*3.); float in_=smoothstep(w+.03,w-.05,dd), ed=exp(-pow((dd-w)/.045,2.))*step(.02,k0.z); tone=mix(tone,.1,in_*.92); glow=glow*(1.-in_*.42)+ed*1.0; size*=1.+ed*.7; } }` },

    { id: 'life', shape: 'cells', bg: '#030506', bg2: '#0b1112', ink: false, pal: ['#ffb38a', '#ffd9b8', '#8fc9c0', '#d8f2ea', '#ffffff', '#ffffff'],
      k: { gen: 0 }, k0: k => [k.gen, 0, 0, 0], look: { exposure: 1.05, bloom: .26, vig: .25 },
      cam: cam([0, .12, 3.3], [0, 0, 0], 40, [.46, .02], [0, .26], 1.1),
      glsl: `
        float L=clamp(k0.x,0.,17.999); int l0=int(floor(L)); float f=ease(L-float(l0));
        int i0=(1<<l0)+(id>>(18-l0)), i1=(1<<(l0+1))+(id>>(17-l0));
        vec3 c0=texelFetch(ex,ivec2(i0&1023,i0>>10),0).xyz*(l0==1?1.32:1.), c1=texelFetch(ex,ivec2(i1&1023,i1>>10),0).xyz*(l0==0?1.32:1.);
        float r0=.66*pow(.5,float(l0)/3.), r1=.66*pow(.5,float(l0+1)/3.); if(l0==0) r0=.74;
        vec3 c=mix(c0,c1,f); float r=mix(r0,r1,f); float w=(1.-smoothstep(9.,14.,L));
        c+=.10*r*flow(c*2.+t*.25)*w; vec3 loc=p.xyz; loc*=1.+.05*snoise(loc*2.+c*7.+t*.4)*w;
        q=(c+loc*r)*1.0; q.xz=rot(t*.16+.4)*q.xz; vec3 nn=loc; nn.xz=rot(t*.16+.4)*nn.xz;
        float ft=abs(dot(normalize(nn),normalize(uEye-q))); float rim=pow(1.-ft,2.4);
        float mem=1.-step(.5,p.w); float big=1.-smoothstep(8.,13.,L);
        glow*=mix(1.,mix(1.,.16+1.7*rim,mem),big); size*=mix(.85,1.,big);
        glow*=.55+.45*smoothstep(-1.1,.7,dot(q,normalize(uEye))); ` },

    { id: 'nerves', shape: 'neurons', bg: '#080203', bg2: '#170506', ink: false, pal: ['#3a1512', '#6b2a22', '#b06a55', '#e8b79c', '#ffe6cf', '#fff8ef'],
      k: { on: 1 }, k0: k => [k.on, 0, 0, 0], look: { exposure: 1.25, bloom: .55, vig: .3, focus: 2.6, aperture: .010 },
      cam: cam([.1, .12, 2.6], [.1, .12, -.4], 44, [-.10, 0], [0, .1], -1.3),
      glsl: `
        float r1=h1(uint(a.w)*7u+9u), sp=.9+.5*r1; float cyc=fract(t*.13*sp+r1); float fr=cyc*3.6-.15, d=p.w-fr;
        float pu=(exp(-d*d*160.)+.40*exp(max(-d,0.)*-7.)*step(d,0.))*k0.x*step(cyc,.92);
        q.x+=.016*sin(t*.5+q.y*2.+a.w); q.z+=.016*cos(t*.43+q.y*1.6+a.w);
        glow=a.z*.55+pu*2.6; tone=mix(tone,5.,clamp(pu,0.,1.)); size*=1.+pu*.7;` },

    { id: 'brains', shape: 'brains', bg: '#190403', bg2: '#2a0705', ink: false, pal: ['#4a130c', '#8a2f1d', '#d9764a', '#ffb58a', '#ffe3c9', '#ffffff'],
      k: { ratio: .66, act: 0 }, k0: k => [k.ratio, k.act, 0, 0], look: { exposure: 1.5, bloom: .30, vig: .2 },
      cam: cam([0, .1, 3.95], [0, 0, 0], 40, [.06, .30], [0, .2], 1.36, 40, [.06, .52, 1.22]),
      glsl: `
        bool hum=p.w>.5; float s=(hum?1.:k0.x)*.86; float an=(hum?-.42:.30)+.22*sin(t*.22); vec3 P=p.xyz, nn=a.xyz;
        P.xz=rot(an)*P.xz; nn.xz=rot(an)*nn.xz; q=P*s; q.x+=hum?.92:-1.02; q.y+=hum?0.:-.86*(1.-k0.x)*.62;
        float f=dot(nn,normalize(uEye-q)), crown=1.-a.w; float key=max(0.,dot(nn,normalize(vec3(-.55,.70,.50)))), rim=pow(1.-clamp(f,0.,1.),3.);
        float act=k0.y*(hum?1.:.35)*smoothstep(.25,.7,snoise(P*2.6+vec3(t*.55,0.,t*.3))*.6+.4*snoise(P*6.+t*.7));
        glow=smoothstep(-.02,.14,f)*(.05+.85*key*pow(crown,1.6)+.55*rim*crown+act*.9); tone=.6+3.6*key*crown+1.3*rim+act*2.; size=.95;` },

    { id: 'earth', shape: 'earth', bg: '#2a0503', bg2: '#430a05', ink: false, pal: ['#5c1509', '#a83a18', '#ff7a33', '#ffb066', '#ffe0ae', '#ffffff'],
      k: { on: 0, lon: -.55, spin: .03 }, k0: k => [k.lon, k.spin, .42, k.on], look: { exposure: .46, bloom: .26, vig: .1 },
      cam: cam([0, 0, 2.55], [0, 0, 0], 44, [.40, -.12], [0, .30], 1.0),
      glsl: `
        vec3 n=normalize(p.xyz); float an=k0.x+t*k0.y; n.xz=rot(an)*n.xz; n.yz=rot(k0.z)*n.yz; q=n*length(p.xyz); float f=dot(n,normalize(uEye-q));
        if(p.w<.5){ float when=1.-pow(clamp((a.z-.28)/1.15,0.,1.),.35)*.75-.2*a.w; float on=smoothstep(when-.06,when+.06,k0.w*1.1); glow*=clamp(f*1.35,0.,1.)*smoothstep(.0,.2,f)*on*(.80+.20*sin(t*3.*a.w+a.w*60.)); }
        else if(p.w<1.5){ glow*=smoothstep(.0,.35,f); }
        else { float l=pow(1.-abs(f),2.2); glow*=l*2.2*smoothstep(-.35,.1,f); tone=1.+2.*l; }` },

    { id: 'tape', shape: 'tape', bg: '#560b05', bg2: '#6d1006', ink: false, pal: ['#7c1a0a', '#a62a10', '#c8441c', '#ff9b5a', '#ffd9a8', '#fff6e4'],
      k: { run: 1 }, k0: k => [k.run, 0, 0, 0], look: { exposure: 1.1, bloom: .42, vig: .18 },
      cam: cam([0, 0, 3.0], [0, 0, 0], 44, [.30, 0], [0, .1], -1.25),
      glsl: `
        float s=p.z, dn=mod(s,2.)<.5?1.:-1., sp=.016+.012*h1(uint(s)+3u); float L=5.96; float u=fract(p.x+dn*t*sp*k0.x+h1(uint(s)+40u));
        float y=(u-.5)*L; vec3 P=vec3((s-2.5)*.70+p.y,y,0.); float bend=y*1.05+s*1.9+t*.10; P.z=.20*sin(bend)-.10*abs(s-2.5); P.x+=.03*sin(bend*.7);
        P.z+=p.y*.35*cos(bend*.8+s); P.xy=rot(-.40)*P.xy; q=P;
        float ed=smoothstep(0.,.03,u)*smoothstep(1.,.97,u); float shade=.62+.38*cos(bend); glow*=ed*mix(shade,1.,p.w); if(p.w>.5) size=1.05;` },

    { id: 'models', shape: 'models', bg: '#8a1405', bg2: '#a51c07', ink: false, pal: ['#a02408', '#c43a10', '#f0692c', '#ffa766', '#ffe0b8', '#ffffff'],
      k: { t: 0, hi: 0 }, k0: k => [k.t, k.hi, 0, 0], look: { exposure: 1.0, bloom: .16, vig: .1 },
      cam: cam([0, 0, 3.2], [0, 0, 0], 40, [0, -.10], [0, .30], 1.56, 40, [.13, -.10, 1]),
      glsl: `
        float show=easeOut((k0.x*1.075-p.x)/.07); float X=(p.x-.5)*3.5, Y=p.y*1.52-.76;
        if(p.w<.5){ float an=h.y*TAU, z=h.z*2.-1., s=sqrt(1.-z*z); float pop=mix(.22,1.+.6*sin(PI*clamp((k0.x*1.075-p.x)*8.,0.,1.)),show); q=vec3(X,mix(-.76,Y,show),0.)+vec3(s*cos(an),s*sin(an),z)*p.z*pop; glow*=mix(.025,1.,show); }
        else { q=vec3(X,-.76+p.y*1.52*show,0.); q.x+=(h.y-.5)*.004; glow*=mix(.05,.9+.2*sin(t*1.5+p.x*30.),show); }` },

    { id: 'horizon', shape: 'horizon', bg: '#c22406', bg2: '#d42f08', ink: false, pal: ['#d8481a', '#f0703a', '#ffb07a', '#ffe0bd', '#ffffff', '#ffffff'],
      k: { lin: 0, t: 0 }, k0: k => [k.lin, k.t, 0, 0], k1: () => [-1.7, 3.9, 2400, 0], look: { exposure: 1.0, bloom: .14, vig: 0 },
      cam: cam([0, 0, 3.2], [0, 0, 0], 40, [0, -.07], [0, .30], 1.58, 40, [.17, -.05, 1]),
      glsl: `
        float show=easeOut((k0.y*1.09-p.x)/.08); float yl=(p.y-k1.x)/(k1.y-k1.x), yn=pow(10.,p.y)/k1.z; float y=mix(yl,yn,k0.x);
        if(p.w>1.5) show=smoothstep(p.x-.01,p.x+.03,k0.y*1.04); y*=show;
        float hop=sin(PI*k0.x)*.10*(h.y-.5); vec2 j=vec2(0.); if(p.w<.5){ float an=h.y*TAU; j=vec2(cos(an),sin(an))*p.z; } else if(p.w<1.5) j=vec2(p.z*(h.y<.5?-1.:1.),0.);
        q=vec3((p.x-.5)*3.5+j.x+hop,y*1.52-.76+j.y,0.); glow*=mix(.13,p.w<1.5?1.:.8+.5*sin(t*2.-p.x*22.),show);
        if(q.y>3.) glow=0.;` },

    { id: 'racks', shape: 'racks', bg: '#e2470a', bg2: '#f7701c', ink: false, glowAt: [.66, .52], pal: ['#e85a16', '#f47a2c', '#ff9d50', '#ffc88c', '#ffeccb', '#ffffff'],
      k: { v: .55 }, k0: k => [k.v, 0, 0, 0], look: { exposure: 1.0, bloom: .35, vig: 0 },
      cam: cam([0, .02, 1.0], [0, .0, -4], 62, [.32, .04], [0, .22], -1, 92),
      glsl: `
        float Z=18.; float z=mod(p.z+t*k0.x,Z)-Z+.9; q=vec3(p.x*.70,p.y,z);
        float bl=p.w>=0.?step(.22,h1(uint(floor(t*(1.5+5.*a.w)+a.w*9.))*31u+uint(id>>3))):1.; float fog=smoothstep(-Z+.9,-Z*.42,z); glow*=mix(.35,1.,bl)*fog*(1.+.9*smoothstep(-6.,-.4,z)); size*=1.05;` },

    { id: 'code', shape: 'code', bg: '#ff8a1c', bg2: '#ffa03a', ink: true, pal: ['#d92a00', '#d92a00', '#c42600', '#3a0c00', '#1c0500', '#1c0500'],
      k: { v: 1, share: 1 }, k0: k => [k.v, k.share, 0, 0], look: { ink: .85, inkBloom: .04 },
      cam: cam([-.10, .62, 1.15], [0, -.20, -.75], 52, [.66, .04], [.10, .46], -1.75),
      glsl: `
        float s=fract(-p.y+t*.0052*k0.x); float Lc=13.; float d=s*Lc-.30; q=vec3(p.x*.98,-.62,.42-d); float typed=clamp((d+.30)*7.,0.,1.);
        float mine=smoothstep(a.w-.012,a.w+.012,k0.y); tone=mix(p.w<.5?.2:1.,p.w<.3?4.9:4.2,mine); q.y+=.05*sin(PI*mine);
        glow*=step((p.x+1.2)/2.4,typed)*smoothstep(Lc-1.,Lc*.40,d); size*=1.1;` },

    { id: 'spiral', shape: 'spiral', bg: '#ffb52e', bg2: '#ffc654', ink: true, pal: ['#5a1500', '#4a1000', '#3a0c00', '#2a0800', '#1a0500', '#100300'],
      k: { z: 0, ph: 0 }, k0: k => [k.z, k.ph, 0, 0], look: { ink: .62, inkBloom: .05 }, size: 1.0,
      cam: cam([0, 1.62, 1.75], [0, .02, 0], 46, [.36, .10], [0, .34], 1.05),
      glsl: `
        uint n0=pcg(uint(id)+11u), n1=pcg(n0^2654435769u), b0=n0-uint(fract(k0.y)*4294967040.), zi=uint(clamp(floor(k0.x),0.,31.)); float zf=k0.x-float(zi);
        uint w=zi==0u?b0:(b0<<zi)|(n1>>(32u-zi)); float x=(float(w>>8u)+.5)*(1./16777216.)*exp2(zf); bool fresh=zi>0u&&((b0>>(32u-zi))&1u)==1u;
        float m=-log2(x); float al=x>1.?1.-smoothstep(.35,.95,zf):1.; if(fresh) al*=smoothstep(0.,.55,zf);
        float S=.615, R=1.62*pow(S,m), bw=.155, M=m+k0.x; float an=TAU*M+.6; float lane=p.y; float clump=h1(uint(floor(M*420.))+5u);
        float rr=R*(1.+lane*bw); q=vec3(rr*cos(an),R*.50+p.z*R*.012-R*.50*0.,rr*sin(an)); q.y=(R*.50-.42)+p.z*R*.014;
        tone=clamp(m*.55+1.,0.,5.); size=a.y*mix(1.15,.5,clamp(m*.12,0.,1.)); glow=al*(.35+.75*clump*clump)*(1.-.6*smoothstep(.6,1.25,abs(lane))); if(m>13.) glow*=.6;` },

    { id: 'zeta', shape: 'zeta', bg: '#ffc63c', bg2: '#ffd45e', ink: true, pal: ['#a84400', '#8a3000', '#6a2000', '#c41a00', '#a81200', '#2a0800'],
      k: { rise: 1, go: 0 }, k0: k => [k.rise, k.go, 0, 0], look: { ink: .62, inkBloom: .03 },
      cam: cam([.95, 1.02, 1.55], [0, -.02, -1.6], 44, [.50, .06], [0, .22], 1.05),
      glsl: `
        float z=p.z, up=smoothstep(z*.8-.02,z*.8+.22,k0.x*1.05); float H=p.w>1.5?1.55:min(p.y,7.5); float y=(H>0.?H*.215:H*.20)*mix(.0,1.,up);
        q=vec3(p.x*1.18,y-.34,.75-z*9.2); float far=smoothstep(1.,.55,z); glow*=far*(p.w<.5?.75:1.); if(p.w>.5&&p.w<1.5){ tone=mix(2.6,4.4,smoothstep(.4,5.,p.y)); } if(p.w<.5) tone=1.+.9*smoothstep(-1.,1.2,p.y); if(p.w>1.5){ glow*=up; } size*=1.05;` },

    { id: 'curve', shape: 'curve', bg: '#ffd257', bg2: '#ffdc78', ink: true, pal: ['#1a0500', '#3a0c00', '#7a1f00', '#b33a00', '#d85a00', '#ff7a00'],
      k: { on: 1 }, k0: k => [k.on, 0, 0, 0], look: { ink: .55, inkBloom: .03 },
      cam: Object.assign(cam([0, 0, 3.2], [0, 0, 0], 40, [.42, -.05], [0, .572], 1.1, 40, [.42, .05, 1]), { tab: 1, small: .12, up: .02 }), // tab: more room under the chart on squarish tall screens
      glsl: `
        float H=1.62, W=2.08, B=-.78; vec4 c=ex1(ex,p.x);
        if(p.w<.5){ float y=c.r*p.y; q=vec3((p.x-.5)*W,y*H+B,0.); q.x+=.004*sin(t*2.+a.w*40.); glow*=.22+.50*p.y; if(c.r<.002) glow*=.5; }
        else if(p.w<1.5){ q=vec3((c.b-.5)*W+p.z*.0055,c.a*H+B+h.z*.012,0.); size*=1.15; }
        else { q=vec3((c.b-.5)*W+p.z*.03,c.a*H+B+(p.y-1.)*.4*fract(t*.2+a.w),0.); glow*=1.-fract(t*.2+a.w); }` },

    { id: 'gates', shape: 'gates', bg: '#ffe48f', bg2: '#ffeaa8', ink: true, pal: ['#e0480a', '#c23400', '#8a2000', '#2a0c00', '#1a0600', '#1a0600'],
      k: { v: 1, sq: 1 }, k0: k => [k.v, k.sq, 0, 0], look: { ink: .62, inkBloom: .03 },
      cam: Object.assign(cam([0, 0, 3.2], [0, 0, 0], 40, [0, .025], [0, .16], 1.52, 40, [.5, .48, 1.9]), { small: .28, up: -.02, mid: [0, .15, 1.2] }),
      glsl: `
        if(p.w<.5){ vec4 c=ex1(ex,fract(p.x+t*.045*k0.x)); float w=mix(.40,c.y,k0.y); q=vec3(c.x,p.y*w+.010*sin(c.x*9.+t+a.w*6.)*w*2.,p.z*.02); float pin=1.-w/.40; tone=mix(a.x,2.,pin); glow*=(.55+.35*pin)*smoothstep(-2.1,-1.8,c.x)*smoothstep(2.1,1.8,c.x); size*=mix(1.05,.8,pin); }
        else { q=p.xyz; q.y+=sign(p.y)*(1.-k0.y)*.5; glow*=k0.y; }` },

    { id: 'white', shape: 'dust', bg: '#ffffff', ink: true, pal: ['#d9dde4', '#cfd5df', '#c4ccd9', '#c4ccd9', '#b9c3d3', '#b9c3d3'],
      k: { on: 1 }, k0: k => [k.on, 0, 0, 0], look: { ink: .55, inkBloom: 0 },
      cam: cam([0, 0, 3.0], [0, 0, 0], 44, [0, 0], [0, 0], 1),
      glsl: `q+=.10*flow(q*.5+t*.05); glow*=k0.x;` },

    { id: 'river', shape: 'river', bg: '#eef5ff', bg2: '#ffffff', ink: true, pal: ['#0b2a6b', '#123f9e', '#1d5fd1', '#2f86e8', '#e0441a', '#e0441a'],
      k: { v: 1 }, k0: k => [k.v, innerWidth < innerHeight ? -.36 : -1.62, 0, 0], look: { ink: .75, inkBloom: .02 },
      cam: Object.assign(cam([0, 0, 3.0], [0, 0, 0], 40, [0, 0], [0, 0], -1), { lift: .16 }), // lift: on squarish tall screens the orange point sits between the two headlines
      glsl: `
        int g=id/14, j=id-g*14; uint gh=uint(g); float lane=floor(h1(gh*3u+1u)*128.), sp=.35+.65*h1(gh*5u+2u); float X=fract(h1(gh*7u+3u)+t*.42*sp*k0.x-float(j)*.0016*sp);
        float y=(lane+.5)/128.*2.-1.; float band=smoothstep(.0,.07,abs(y+.02)); q=vec3((X-.5)*4.6,y*1.18+.004*sin(X*40.+lane),0.); tone=a.x; glow=.62*(1.-float(j)/17.)*band; size=1.05;
        if(id==uYou){ q=vec3(k0.y+.012*t,-.024,.05); tone=5.; glow=.6; size=1.6; }` },

    { id: 'century', shape: 'ruler', bg: '#d3e4ff', bg2: '#e2eeff', ink: true, pal: ['#0a1f52', '#17347d', '#c9330f', '#0f7a5a', '#7a2bb0', '#0a1f52'],
      k: { sq: 0, zm: 0 }, k0: k => [k.sq, k.zm, 0, 0], look: { ink: .8, inkBloom: .02 },
      cam: cam([0, 0, 3.2], [0, 0, 0], 40, [0, -.04], [0, .12], 1.6, 40, [.10, .01, 1.12]),
      glsl: `
        float X=(p.x-.5)*3.5, s=ease(clamp(k0.x*1.35-p.x*.35,0.,1.)), z=ease(k0.y), x=mix(mix(X,X*.1+1.22,s),X,z);
        if(p.w<.5){ q=vec3(x,-.62+p.y*mix(1.,1.7,z),0.); glow*=mix(mix(.42,.16,s),a.x<.5?.95:.20,z); } else if(p.w<1.5) q=vec3(x+p.z,-.62+p.y,0.); else q=vec3(x+p.z,-.62+p.y,0.);
        q.x+=sin(PI*s)*.05*(h.y-.5);` },

    { id: 'pore', shape: 'pore', bg: '#b4cfff', bg2: '#cfe0ff', ink: true, pal: ['#0c2f8f', '#1559c7', '#d8401c', '#0c8a66', '#f0a400', '#5a2ea6'],
      k: { open: 1, tilt: .62 }, k0: k => [k.open, k.tilt, 0, 0], look: { ink: .72, inkBloom: .03 }, size: 1.0,
      cam: cam([0, 0, 3.3], [0, 0, 0], 40, [-.46, .05], [0, .52], 1.13, 40, [-.62, .05, 1.2]),
      glsl: `
        float b=.5-.5*cos(t*.55); vec3 P=mix(a.xyz,p.xyz,b*k0.x); float g=a.w; tone=g<=1.5?4.:g<=2.5?5.:g<=3.5?2.:g<=7.5?0.:g<=8.5?2.:g<=9.5?0.:g<=12.5?2.:g<=21.5?1.:g<=22.5?3.:g<=23.5?3.:4.;
        P.xy=rot(t*.07)*P.xy; P.yz=rot(-k0.y+.12*sin(t*.23))*P.yz; q=P*1.06; size=1.05; glow=.62+.38*smoothstep(-.6,.5,q.z);` },

    { id: 'robots', shape: 'robots', bg: '#7fa9f7', bg2: '#95b8fb', ink: true, pal: ['#081a4a', '#10307a', '#0a2360', '#d8401c', '#d8401c', '#d8401c'],
      k: { gen: 0 }, k0: k => [k.gen, 0, 0, 0], look: { ink: .8, inkBloom: .03 },
      cam: cam([2.1, 1.75, 2.9], [0, .02, 0], 33, [.44, .10], [0, .24], 1.15),
      glsl: `
        int g=id>>8; float L=clamp(k0.x,0.,10.), l0=min(floor(L),9.), f=ease(L-l0); vec2 c0=vec2(0.), c1=vec2(0.); vec2 e0=vec2(1.), e1=vec2(1.);
        for(int b=0;b<10;b++){ float bit=float((g>>b)&1), w=float(1<<(b/2)); if(float(b)<l0){ if((b&1)==0) c0.x+=bit*w; else c0.y+=bit*w; if((b&1)==0) e0.x=w*2.; else e0.y=w*2.; } if(float(b)<l0+1.){ if((b&1)==0) c1.x+=bit*w; else c1.y+=bit*w; if((b&1)==0) e1.x=w*2.; else e1.y=w*2.; } }
        vec2 g0=c0-(e0-1.)*.5, g1=c1-(e1-1.)*.5; vec2 cc=mix(g0,g1,f); float ext=mix(max(e0.x,e0.y),max(e1.x,e1.y),f); int arm=g&((1<<int(l0+(f>.5?1.:0.)))-1); float ph=h1(uint(arm)+17u)*TAU;
        float w=t*1.1+ph; float yaw=.9*sin(w*.5)+ph, sh=.35+.28*sin(w), el=-1.75+.45*sin(w+1.1), wr=-1.2-.4*sin(w+.6); vec3 P=p.xyz; float j=p.w;
        if(j>3.5){ P.xy=rot(wr)*P.xy; P.y+=.52; } if(j>2.5){ P.xy=rot(el)*P.xy; P.y+=.62; } if(j>1.5){ P.xy=rot(sh)*P.xy; P.y+=.30; } if(j>.5) P.xz=rot(yaw)*P.xz;
        float sc=1.12/pow(ext,.86); q=vec3(cc.x*.98,0.,cc.y*.98)*sc+P*sc; q.y-=.34*sc+.1; size=mix(1.0,.62,clamp(L/10.,0.,1.)); glow*=mix(.55,1.,clamp(L/8.,0.,1.));` },

    { id: 'sun', shape: 'sun', bg: '#1f4fd6', bg2: '#2f66ee', ink: false, glowAt: [.66, .5], pal: ['#6f9bff', '#a9c6ff', '#dbe8ff', '#fff6d8', '#ffffff', '#ffffff'],
      k: { on: 44 }, k0: k => [k.on, 0, 0, 0], look: { exposure: 1.0, bloom: .42, vig: 0 },
      cam: cam([0, .9, 3.6], [0, 0, 0], 42, [.44, .04], [0, .26], 1.1),
      glsl: `
        float R0=.50; if(p.w<0.){ vec3 d=p.xyz; float n=fbm(d*3.2+vec3(t*.05)), m=snoise(d*15.+t*.12); q=d*R0*(1.+.012*n); float f=dot(d,normalize(uEye-q)); glow=smoothstep(0.,.15,f)*(.60+.35*n+.22*m+.25*f); tone=3.4+.8*n+.5*m; }
        else { float R=p.x*R0, an=p.y+t*.30/pow(p.x,1.5); vec3 P=vec3(R*cos(an),0.,R*sin(an)); P.yz=rot(p.z)*P.yz; P.xz=rot(p.w-10.)*P.xz; q=P;
          vec3 v=normalize(uEye-q); float bb=dot(q,v), dd=length(q-v*bb), on=smoothstep(a.w-.35,a.w+.05,k0.x);
          if(dd<R0*1.002){ glow=bb>0.?on:0.; tone=-1.; size=2.5; } else { glow=on*.55; size=.9; } }` },

    { id: 'reach', shape: 'galaxy', bg: '#0a1f7a', bg2: '#12309c', ink: false, pal: ['#ffb52e', '#ffd0dc', '#7f9bf0', '#b9cbff', '#e6edff', '#ffffff'],
      k: { spin: .03, life: 0 }, k0: k => [0, k.spin, k.life, 0], look: { exposure: 1.0, bloom: .40, vig: .1 },
      cam: cam([.2, 1.55, 2.35], [0, -.06, 0], 42, [.26, .06], [0, .22], 1.15), glsl: null /* same arrangement as cosmos */ },

    { id: 'hourglass', shape: 'hourglass', bg: '#060b33', bg2: '#0b1450', ink: false, pal: ['#ff5a26', '#ff8f4a', '#ffd0a0', '#ffffff', '#b9d2ff', '#6f9bff'],
      k: { v: 1 }, k0: k => [k.v, 0, 0, 0], look: { exposure: 1.0, bloom: .45, vig: .15 },
      cam: cam([0, .55, 3.3], [0, 0, 0], 42, [0, -.12], [0, .1], 1.3),
      glsl: `
        float sg=sign(p.x)*pow(abs(p.x),.8); float s=mod(sg+1.+t*.012*k0.x,2.)-1.; float x=sign(s)*pow(abs(s),1.25); float r=sqrt(.0004+pow(abs(x),1.7)*.74); float an=p.y+t*.10*(p.w>.5?-1.:1.);
        float wob=1.+.05*snoise(vec3(x*3.,cos(an)*1.5,sin(an)*1.5)+t*.05); q=vec3(x*2.25,r*p.z*wob*sin(an),r*p.z*wob*cos(an)); tone=2.5+2.5*clamp(x*1.6,-1.,1.); float nk=exp(-abs(x)*9.);
        glow*=(.40+1.8*nk)*smoothstep(1.,.86,abs(s)); if(p.w>.5) glow*=1.2; size*=mix(1.,.75,nk);` },

    { id: 'flock', shape: 'flock', bg: '#02030f', bg2: '#05081f', ink: false, pal: ['#1a2f80', '#3a5fd0', '#8fb0ff', '#ffe0c0', '#ffb070', '#ffffff'],
      k: { sp: 1, eye: 0 }, k0: k => [k.sp, k.eye, 0, 0], look: { exposure: 1.1, bloom: .5, vig: .2 },
      cam: cam([0, 0, 3.0], [0, 0, 0], 42, [0, 0], [0, 0], 1),
      glsl: `
        vec4 c=ex1(ex,p.w); float w=(.085+.31*pow(p.w,.8))*k0.x; vec3 o=p.xyz*w; o+=flow(c.xyz*.9+p.xyz*1.6+t*.12)*w*.55; o.xy=rot(p.w*2.2+t*.25)*o.xy; q=c.xyz+o; glow*=1.15-.75*p.w; size*=1.-.25*p.w;` },

    { id: 'ledger', shape: 'ledger', bg: '#000000', bg2: '#05060a', ink: false, pal: ['#2a3350', '#5b6b96', '#93a3cc', '#c8d3ee', '#ffffff', '#ff6a2a'],
      k: { out: 0 }, k0: k => [k.out, 0, 0, 0], look: { exposure: 1.0, bloom: .30, vig: 0 },
      cam: Object.assign(cam([0, 0, 3.5], [0, 0, 0], 40, [0, .36], [0, .34], 1.62, 40, [.55, -.35, 2.1]), { mid: [0, .42, 1.1] }),
      glsl: `
        float c=a.w, sw=.34*sin(t*.55+c*1.9); vec2 d=p.xy*.176; float s=0.; if(p.w>.5){ s=ease(clamp(k0.x*1.6-h.y*.6,0.,1.)); sw*=1.-s; }
        q=vec3(-1.896+mod(c,9.)*.474+d.x*cos(sw),.03+(1.-floor(c/9.))*.42+d.y,d.x*sin(sw)); float edge=smoothstep(.93,.985,p.z);
        glow*=.42+.25*sin(sw*2.4+d.x*5.)+.9*edge; tone+=edge*1.6; if(p.w>.5){ tone=mix(tone,5.,s); glow=mix(glow,1.05,s); size=mix(1.,1.25,s); }` },

    { id: 'eye', shape: 'eye', bg: '#000000', bg2: '#020308', ink: false, pal: ['#ffd08a', '#ff8a2a', '#c85a1a', '#3f7fd0', '#2a5fd0', '#8fb8ff'],
      k: { pupil: .30, open: 1 }, k0: k => [k.pupil, k.open, 0, 0], look: { exposure: 1.2, bloom: .24, vig: .15 },
      cam: cam([0, 0, 3.0], [0, 0, 0], 40, [0, 0], [0, 0], 1.25),
      glsl: `
        float pu=k0.x+.012*sin(t*.7)+.006*sin(t*1.9); float R=1.0; float s=p.y; float r=(pu+s*(1.-pu))*R; float an=p.x+.010*sin(s*9.-t*.5+p.x*3.)*(1.-s); q=vec3(r*cos(an),r*sin(an),.16*s*s-.10+p.z*.004);
        if(p.w<.5){ float am=smoothstep(.62,.14,s+.13*sin(p.x*7.)+.10*a.w); tone=mix(3.1+1.2*a.w,.9+1.1*a.w,am); glow*=.75*smoothstep(0.,.05,s)*(1.-.75*smoothstep(.84,1.,s)); glow*=.80+.30*sin(p.x*5.+t*.35); }
        else if(p.w<1.5){ tone=.4+.8*h.y; glow*=.75; } else { tone=4.2; glow*=.6; }
        float lid=abs(q.y)/(k0.y*1.25*sqrt(max(0.,1.-pow(q.x/1.75,2.)))+1e-4); glow*=smoothstep(1.02,.97,lid);` },
  ];
  const by = id => self.SCENES.find(s => s.id === id);
  by('reach').glsl = by('cosmos').glsl.replace('glow=glow*(1.-in_*.42)+ed*1.0;', 'glow=glow*mix(.62,1.15,in_)+ed*1.4;');
  self.SCENES.push(Object.assign({}, by('spiral'), { id: 'ignition', bg: '#fff0b4', bg2: '#fff6cf' }));

  /* The same arrangements again, all lit on black, for the slide that gives the trick away. */
  const again = (id, pal, o = {}) => Object.assign({}, by(id), { id: 'again-' + id, ink: false, bg: '#000000', bg2: '#05060a', glowAt: [.5, .5], pal, look: Object.assign({ exposure: 1, bloom: .3, vig: .2 }, o.look) }, o.s);
  self.REPLAY = [
    again('cosmos', by('cosmos').pal, { look: { exposure: .95, bloom: .34 } }), again('life', by('life').pal, { s: { k: { gen: 5 } } }), again('nerves', ['#3a1512', '#6b2a22', '#b06a55', '#e8b79c', '#ffe6cf', '#fff8ef'], { look: { exposure: 1.25, bloom: .5, focus: 2.6, aperture: .01 }, s: { cam: cam([.1, .12, 2.6], [.1, .12, -.4], 44, [.10, 0], [0, .1], -1.3) } }),
    again('brains', by('brains').pal, { look: { exposure: 1.5 } }), again('earth', by('earth').pal, { s: { k: Object.assign({}, by('earth').k, { on: 1 }) }, look: { exposure: .5, bloom: .42 } }), again('code', ['#ff5a2a', '#ff5a2a', '#ff7a40', '#ffb070', '#ffd9a8', '#ffe8c8'], { s: { k: { v: 1, share: .964 } }, look: { exposure: .9, bloom: .2 } }),
    again('zeta', ['#7a3a10', '#a85a1c', '#d8842c', '#ff9a4a', '#ffd0a0', '#ffffff'], { look: { exposure: .9, bloom: .25 } }), again('pore', ['#4f86ff', '#7fb0ff', '#ff7a4a', '#4fe0b0', '#ffc04a', '#b08cff'], { look: { exposure: .55, bloom: .2 }, s: { cam: cam([0, 0, 3.3], [0, 0, 0], 40, [.46, .05], [0, .52], 1.13) } }), again('robots', ['#6f9bff', '#a9c6ff', '#dbe8ff', '#ff8a5a', '#ff8a5a', '#ff8a5a'], { s: { k: { gen: 6 } }, look: { exposure: .7, bloom: .25 } }),
    again('sun', by('sun').pal, { look: { exposure: .9, bloom: .42 } }),
  ];
  // charts, and whatever the words ask you to count or find, keep both edges in view on squarish screens
  for (const s of [...['brains', 'models', 'horizon', 'curve', 'gates', 'century', 'pore', 'robots', 'ledger'].map(by), ...self.REPLAY]) s.cam = Object.assign({}, s.cam, { wide: 1 });
})();

// One compact image pipeline: scene, soft bloom chain, light shafts, then a single final pass at screen size.
import * as THREE from 'three';

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra });

export class Post {
  constructor(renderer) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.levels = Array.from({ length: 6 }, target); this.ups = Array.from({ length: 5 }, target); this.rays = [target(), target()];
    this.down = pass({ t: null, px: new THREE.Vector2(), first: 0 }, `uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 v;
      vec3 s(float x,float y){ vec3 c=texture2D(t,v+px*vec2(x,y)).rgb; return first>.5?min(c,vec3(14.)):c; }
      void main(){ vec3 c=s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(0.,2.)+s(-2.,0.)+s(2.,0.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125; gl_FragColor=vec4(max(c,vec3(0.)),1.); }`);
    this.up = pass({ t: null, b: null, px: new THREE.Vector2() }, `uniform sampler2D t,b; uniform vec2 px; varying vec2 v; vec3 s(float x,float y){ return texture2D(t,v+px*vec2(x,y)).rgb; }
      void main(){ vec3 c=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.)+2.*(s(0.,-1.)+s(0.,1.)+s(-1.,0.)+s(1.,0.))+4.*s(0.,0.))/16.; gl_FragColor=vec4(mix(texture2D(b,v).rgb,c,.62),1.); }`);
    this.shaft = pass({ t: null, d: null, sun: new THREE.Vector2(), step: 1, first: 1 }, `uniform sampler2D t,d; uniform vec2 sun; uniform float step,first; varying vec2 v;
      void main(){ vec2 q=(sun-v)*step; vec3 c=vec3(0.); float w=0.; for(int i=0;i<8;i++){ vec2 p=v+q*float(i)/8.; float k=1.-float(i)*.06; vec3 s; if(first>.5){ float sky=smoothstep(.9995,1.,texture2D(d,p).r); vec3 a=texture2D(t,p).rgb; s=min(a,vec3(3.))*sky*smoothstep(.75,.0,distance(p,sun)); } else s=texture2D(t,p).rgb; c+=s*k; w+=k; } gl_FragColor=vec4(c/w,1.); }`);
    // Contact shadow: where surfaces meet, less of the sky can reach them. Drawn at half size.
    this.ao = pass({ d: null, inv: new THREE.Vector2(1, 1), px: new THREE.Vector2(), T: 0 }, `uniform sampler2D d; uniform vec2 inv,px; uniform float T; varying vec2 v;
      float Z(vec2 u){ float z=texture2D(d,u).r; return .1*1100./(1100.-z*(1100.-.1)); } vec3 P(vec2 u,float z){ return vec3((u*2.-1.)*inv*z,-z); }
      void main(){ float z=Z(v); if(z>70.){ gl_FragColor=vec4(1.); return; } vec3 p=P(v,z); vec3 r=P(v+vec2(px.x,0.),Z(v+vec2(px.x,0.)))-p, l=p-P(v-vec2(px.x,0.),Z(v-vec2(px.x,0.))), u=P(v+vec2(0.,px.y),Z(v+vec2(0.,px.y)))-p, b=p-P(v-vec2(0.,px.y),Z(v-vec2(0.,px.y))); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, R=1.1, s=0.; vec2 rad=min(R/(z*inv),vec2(.16));
      for(int i=0;i<9;i++){ float k=(float(i)+.6)/9., a=j+float(i)*2.4; vec2 q=v+vec2(cos(a),sin(a))*rad*.5*k; vec3 o=P(q,Z(q))-p; float D=dot(o,o); s+=max(dot(o,n)-.02*z*.1-.015,0.)/(D+.06)*smoothstep(R*R*1.6,0.,D); }
      float a=clamp(1.-s*.34,0.,1.); gl_FragColor=vec4(vec3(mix(a,1.,smoothstep(40.,70.,z))),1.); }`); this.shade = target();
    this.final = pass({ ao: null, ap: new THREE.Vector2(),  t: null, b: null, b2: null, r: null, d: null, px: new THREE.Vector2(), time: 0, exposure: 1, heat: 0, bloom: 0.09, rays: 0.5, slow: 0, zoom: 0, hurt: 0, grey: 0, dark: 0, bars: 0, flash: 0, dof: 0, focus: 8, aspect: 1, tint: new THREE.Color('#fff'), lift: new THREE.Color('#000'), sat: 1.1, wave: new THREE.Vector4(0.5, 0.5, 0, 0) }, `
      uniform sampler2D t,b,b2,r,d,ao; uniform vec2 px,ap; uniform float time,exposure,heat,bloom,rays,slow,zoom,hurt,grey,dark,bars,flash,dof,focus,aspect,sat; uniform vec3 tint,lift; uniform vec4 wave; varying vec2 v;
      vec3 tone(vec3 x){ const float P=1.,a=1.05,m=.24,l=.38,c=1.28; float l0=((P-m)*l)/a,S0=m+l0,S1=m+a*l0,C2=(a*P)/(P-S1); vec3 w0=1.-smoothstep(0.,m,x),w2=step(m+l0,x),w1=1.-w0-w2; vec3 T=m*pow(x/m,vec3(c)),L=m+a*(x-m),S=P-(P-S1)*exp(-(C2*(x-S0))/P); return T*w0+L*w1+S*w2; }
      float hash(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec2 u=v, c=v-.5; float rr=dot(c,c);
      if(wave.w>0.){ vec2 q=(v-wave.xy)*vec2(aspect,1.); float l=length(q); float k=smoothstep(.13,0.,abs(l-wave.z))*wave.w; u-=normalize(q+1e-5)*k*.035/vec2(aspect,1.); }
      if(heat>0.){ float hd=110./(1100.-texture2D(d,v).r*1099.9); u+=vec2(sin(v.y*120.-time*6.+sin(v.x*34.+time*2.)*1.6),.5*sin(v.x*80.+time*4.))*heat*smoothstep(18.,110.,hd)*smoothstep(.85,.5,v.y); }   // hot air over lava
      vec3 col; float ab=(slow*.006+hurt*.006)*(.3+rr*3.);
      if(zoom>.01){ col=vec3(0.); for(int i=0;i<7;i++) col+=texture2D(t,u-c*zoom*rr*.55*float(i)/7.).rgb; col/=7.; }
      else { vec3 m=texture2D(t,u).rgb; if(ab>.0004){ m.r=texture2D(t,u+c*ab*2.).r; m.b=texture2D(t,u-c*ab*2.).b; } vec3 n=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb; vec3 sh=m+(m-n*.25)*.30; col=clamp(sh,m*.6,m*1.4+.02); }
      float oc=(texture2D(ao,u+ap*vec2(-1.,-1.)).r+texture2D(ao,u+ap*vec2(1.,-1.)).r+texture2D(ao,u+ap*vec2(-1.,1.)).r+texture2D(ao,u+ap*vec2(1.,1.)).r)*.25; col*=mix(1.,oc,(1.-smoothstep(.6,1.6,max(col.r,max(col.g,col.b))))*.92);
      if(dof>.01){ float z=texture2D(d,u).r; float dist=.1*1100./(1100.-z*(1100.-.1)); float k=smoothstep(focus*1.5,focus*6.,dist)*dof; col=mix(col,texture2D(b2,u).rgb,k*.85); }
      vec3 bl=texture2D(b,u).rgb; col=mix(col,bl,bloom)+max(bl-.55,0.)*bloom*1.6; col+=texture2D(r,u).rgb*rays;
      col*=exposure; col=mix(lift,vec3(1.),smoothstep(0.,.35,dot(col,vec3(.33))))*0.+col+lift*(1.-smoothstep(0.,.4,dot(col,vec3(.33)))); col=tone(max(col,vec3(0.)));
      float g=dot(col,vec3(.299,.587,.114)); col=mix(vec3(g),col,sat*(1.-slow*.12)); if(grey+dark>.01){ float red=smoothstep(.06,.3,col.r-max(col.g,col.b)); col=mix(col,vec3(g)*vec3(.94,.98,1.04),grey*(1.-red*.9)); float far=step(.9999,texture2D(d,u).r); col*=1.-dark*mix(.42,.74,far)*(1.-red*.7); } col*=mix(vec3(1.),vec3(.92,.93,1.02),slow*.7); col*=tint; col*=mix(vec3(.93,1.01,1.05),vec3(1.05,1.,.91),smoothstep(.08,.6,g)); col+=vec3(.004,.0065,.008)*(1.-g);
      col*=1.-rr*(.32+slow*.9); col=mix(col,vec3(.75,.02,.05)*(.4+g),hurt*smoothstep(.12,.5,rr)*.8); col=mix(col,vec3(1.),flash);
      col=clamp(col,0.,1.)*(1.-smoothstep(.16,.62,rr)*.5); col=pow(col,vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.30); col+=(hash(gl_FragCoord.xy+fract(time)*60.)-.5)*.026; col*=step(bars*.115,v.y)*step(v.y,1.-bars*.115); gl_FragColor=vec4(col,1.); }`);
    this.u = this.final.uniforms;
  }
  size(w, h) {
    this.main.setSize(w, h); let a = w, b = h;
    for (const l of this.levels) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); l.setSize(a, b); }
    this.ups.forEach((l, i) => l.setSize(this.levels[i].width, this.levels[i].height)); for (const r of this.rays) r.setSize(this.levels[1].width, this.levels[1].height);
    this.u.px.value.set(1 / w, 1 / h); const s = this.levels[0]; this.shade.setSize(s.width, s.height); this.ao.uniforms.px.value.set(1 / s.width, 1 / s.height); this.u.ap.value.set(1 / s.width, 1 / s.height);
  }
  draw(material, to) { this.quad.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.scene, this.camera); }
  render(scene, camera, sun) {
    const r = this.renderer, auto = r.shadowMap.needsUpdate; r.setRenderTarget(this.main); r.render(scene, camera); this.calls = r.info.render.calls; this.tris = r.info.render.triangles; void auto;
    const e = camera.projectionMatrix.elements; this.ao.uniforms.inv.value.set(1 / e[0], 1 / e[5]); this.ao.uniforms.d.value = this.main.depthTexture; this.draw(this.ao, this.shade); this.u.ao.value = this.shade.texture;
    let src = this.main; const d = this.down.uniforms;
    this.levels.forEach((l, i) => { d.t.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.first.value = i ? 0 : 1; this.draw(this.down, l); src = l; });
    const u = this.up.uniforms; let low = this.levels[5];
    for (let i = 4; i >= 0; i--) { u.t.value = low.texture; u.b.value = this.levels[i].texture; u.px.value.set(1 / low.width, 1 / low.height); this.draw(this.up, this.ups[i]); low = this.ups[i]; }
    const f = this.u; f.t.value = this.main.texture; f.b.value = this.ups[0].texture; f.b2.value = this.levels[1].texture; f.d.value = this.main.depthTexture; f.r.value = this.rays[1].texture; f.aspect.value = camera.aspect;
    if (sun) { const s = this.shaft.uniforms; s.sun.value.copy(sun); s.t.value = this.levels[1].texture; s.d.value = this.main.depthTexture; s.first.value = 1; s.step.value = 0.85; this.draw(this.shaft, this.rays[0]); s.t.value = this.rays[0].texture; s.first.value = 0; s.step.value = 0.12; this.draw(this.shaft, this.rays[1]); }
    this.draw(this.final, null);
  }
}

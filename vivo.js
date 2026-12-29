(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mqCel = matchMedia('(max-width:899px)');
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const raiz = document.documentElement;
let ancho = 0, dpr = 1;
const alMedir = [];
function medir() {
  const w = raiz.clientWidth;
  dpr = Math.min(devicePixelRatio || 1, 3);
  if (w !== ancho) { ancho = w; raiz.style.setProperty('--vw', w + 'px'); }
  alMedir.forEach(f => f());
}
const uE = () => ancho / (mqCel.matches ? 390 : 1440);

/* ---------- un solo reloj ---------- */
const tareas = new Set();
let t = 0, antes = 0;
function cuadro(ms) {
  const dt = Math.min(.05, (ms - antes) / 1000 || 0); antes = ms; t += dt;
  tareas.forEach(f => f(t, dt));
  requestAnimationFrame(cuadro);
}
function alVer(el, f, umbral = .25) {
  const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { o.disconnect(); f(); } }), { threshold: umbral });
  o.observe(el);
}
function visible(el, margen = '120px') {
  const v = { si: false };
  new IntersectionObserver(es => { v.si = es[es.length - 1].isIntersecting; }, { rootMargin: margen }).observe(el);
  return v;
}
function correr(dur, paso, fin) {
  let k = 0;
  const f = (_, dt) => { k = Math.min(1, k + dt / dur); paso(k); if (k === 1) { tareas.delete(f); fin && fin(); } };
  tareas.add(f); return () => tareas.delete(f);
}
const puntero = { x: -9999, y: -9999 };
addEventListener('pointermove', e => { puntero.x = e.clientX; puntero.y = e.clientY; }, { passive: true });
raiz.addEventListener('pointerleave', () => { puntero.x = puntero.y = -9999; });

/* ---------- shaders sobre los renders de Blender ---------- */
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const BASE = `#version 300 es
precision highp float;
uniform vec2 uLado;uniform float uK,uTop,uAlto,t,uLod,s;out vec4 o;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float caja(vec2 q){q=1.-smoothstep(vec2(.72),vec2(1.),abs(q));return q.x*q.y;}
vec2 aqui(){return vec2(gl_FragCoord.x,uAlto-gl_FragCoord.y)/uK+vec2(0.,uTop);}
`;
const MAR = BASE + `
uniform sampler2D T0,T1,T2,M;uniform vec3 uCorte;
uniform vec4 G[8];uniform vec2 D[8];uniform vec4 uLan;uniform vec3 uMov;
uniform float uMar,uPiso;uniform vec4 uCana;uniform vec2 uTira,uSol;uniform vec3 R[6];
vec4 tex(vec2 p){
  p.x=clamp(p.x,.5,uLado.x-.5);p.y=clamp(p.y,.5,uLado.y-.5);float x=p.x/uLado.x;
  if(p.y<uCorte.x)return textureLod(T0,vec2(x,p.y/uCorte.x),uLod);
  if(p.y<uCorte.y)return textureLod(T1,vec2(x,(p.y-uCorte.x)/(uCorte.y-uCorte.x)),uLod);
  return textureLod(T2,vec2(x,(p.y-uCorte.y)/(uCorte.z-uCorte.y)),uLod);}
void main(){
  vec2 p=aqui(),d=vec2(0.);vec4 m=texture(M,p/uLado);
  float hondo=smoothstep(uMar+6.*s,uMar+110.*s,p.y),bajo=step(uMar+4.*s,p.y);
  // lancha y pescador: cabecean juntos
  float wl=caja((p-uLan.xy)/uLan.zw);vec2 b=p-uLan.xy;
  d+=wl*(uMov.xy+uMov.z*vec2(-b.y,b.x));
  // la caña cede en la punta (uCana: punta, mano)
  float c=clamp((uCana.z-p.x)/(uCana.z-uCana.x),0.,1.),yc=uCana.y+(uCana.w-uCana.y)*pow(1.-c,2.);
  float wc=c*c*exp(-pow((p.y-yc)/(26.*s+8.),2.));if(p.x<uCana.x)wc*=exp(-pow((uCana.x-p.x)/(22.*s+6.),2.));
  d+=wc*uTira;
  // nubes y hojas
  float cielo=(1.-smoothstep(uMar*.38,uMar*.55,p.y))*(1.-smoothstep(uLado.x*.58,uLado.x*.7,p.x));
  d.x+=cielo*9.*s*sin(t*.16+p.y*.006/s);
  d+=m.b*s*vec2(3.4*sin(t*1.1+p.y*.018/s+p.x*.01/s)+1.3*sin(t*2.7+p.x*.05/s),1.7*sin(t*1.4+p.x*.022/s));
  // línea del agua y brillo encima
  float lin=exp(-pow((p.y-uMar)/(20.*s),2.));
  d.y+=lin*s*(3.4*sin(p.x*.017/s+t*1.25)+1.8*sin(p.x*.039/s-t*1.9));
  float mesa=smoothstep(uMar-88.*s,uMar-60.*s,p.y)*(1.-smoothstep(uMar-20.*s,uMar,p.y))*(1.-wl);
  d.x+=mesa*s*3.*sin(p.y*.42/s+t*1.6+p.x*.01/s);
  // refracción, pasto y cardúmenes
  d+=hondo*s*vec2(1.9*sin(p.y*.021/s+t*.9)+.9*sin(p.y*.05/s-t*1.3),1.3*sin(p.x*.019/s+t*.75));
  d.x+=m.r*s*(8.*sin(t*.95+p.x*.006/s+p.y*.004/s)+3.5*sin(t*1.7-p.y*.028/s+p.x*.01/s));
  for(int i=0;i<8;i++){vec2 q=(p-G[i].xy)/G[i].zw;float w=1.-smoothstep(.55,1.,length(q));
    d+=w*(D[i]+vec2(0.,1.3*s*sin(p.x*.09/s-t*5.5+float(i))));}
  // ondas donde pasa la mano
  float luz=0.;
  for(int i=0;i<6;i++){vec2 q=p-R[i].xy;float l=length(q)+.01,a=R[i].z,fr=l-a*150.*s;
    float w=exp(-fr*fr/(1400.*s*s))*exp(-a*1.9)*sin(fr*.13/s)*bajo;d+=q/l*w*7.*s;luz+=w;}
  vec4 k4=tex(p-d);vec3 k=k4.rgb;
  // rayos que oscilan desde el sol
  float an=(p.x-uSol.x)/(p.y-uSol.y),r=n(vec2(an*15.+t*.10,t*.13))*.6+n(vec2(an*34.-t*.16,4.+t*.2))*.4;
  float f=hondo*(1.-smoothstep(uMar+500.*s,uPiso,p.y));
  k*=1.+(r-.5)*.26*f;
  k+=vec3(.5,.9,.8)*pow(max(r-.52,0.),1.4)*.16*f;
  // luz del agua sobre el fondo: sube y baja alrededor del tono del render, sin quemarlo
  float ca=smoothstep(uPiso+90.*s,uPiso+330.*s,p.y);vec2 cp=p/s*vec2(.021,.045);
  float web=1.-abs(2.*n(cp+vec2(t*.22,t*.1)+n(cp*1.7-t*.16))-1.);
  k*=1.+ca*(web-.62)*.15;
  k*=1.+mesa*.2*(n(vec2(p.x*.05/s+t*.5,p.y*.3/s-t*.9))-.5);
  k+=luz*.05;
  o=vec4(clamp(k,0.,1.),1.)*k4.a;}`;
const NOCHE = BASE + `
uniform sampler2D T0;uniform vec4 uLan;uniform vec3 uMov;uniform float uMar;uniform vec2 uFar;uniform vec3 uLuna;
vec3 tex(vec2 p){return textureLod(T0,clamp(p/uLado,.001,.999),uLod).rgb;}
void main(){
  vec2 p=aqui(),d=vec2(0.);float wl=caja((p-uLan.xy)/uLan.zw);vec2 b=p-uLan.xy;
  float agua=smoothstep(uMar,uMar+16.*s,p.y),z=clamp((p.y-uMar)/(200.*s),0.,1.);
  d+=wl*(uMov.xy+uMov.z*vec2(-b.y,b.x));
  float w=agua*(1.-wl);
  d+=w*s*(.6+3.4*z)*vec2(1.5*sin(p.y*.24/s-t*2.1+sin(p.x*.012/s))+.8*sin(p.y*.55/s+t*3.1),.55*sin(p.x*.03/s+t*1.5+p.y*.05/s));
  vec3 k=tex(p-d);float l=dot(k,vec3(.3,.6,.1));
  // reflejo del farol y de la luna
  float br=n(vec2(p.x*.09/s+t*.7,p.y*.45/s-t*2.4));
  k*=1.+w*smoothstep(.25,.8,l)*(br-.45)*1.1;k*=1.+w*(br-.5)*.14;
  // estrellas
  float cielo=(1.-smoothstep(uMar*.55,uMar*.75,p.y))*step(uLuna.z,distance(p,uLuna.xy));
  if(cielo>0.){vec2 e=vec2(4.*s,0.);vec3 m=max(max(tex(p+e),tex(p-e)),max(tex(p+e.yx),tex(p-e.yx)));
    vec3 st=max(k-m-.02,0.);k+=cielo*st*(.5+1.1*sin(t*2.+p.x*.11/s+p.y*.07/s));}
  // farol
  vec2 fa=uFar+uMov.xy;float g=length(p-fa)/s,te=.8+.2*sin(t*7.3)*sin(t*2.9)+.12*sin(t*13.1);
  k+=vec3(1.,.78,.45)*te*(.34*exp(-g*g/900.)+.13*exp(-g/70.));
  o=vec4(k,1.);}`;
const BV = `#version 300 es
in vec4 a;uniform vec2 uLado;uniform float uK,uTop,uAlto;out float f;
void main(){vec2 q=vec2(a.x*uK/(uLado.x*uK)*2.-1.,1.-(a.y-uTop)*uK/uAlto*2.);gl_Position=vec4(q,0.,1.);gl_PointSize=max(2.,a.z*uK*2.+2.);f=a.w;}`;
const BF = `#version 300 es
precision highp float;in float f;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;
float an=smoothstep(.55,.82,r)*(1.-smoothstep(.86,1.,r)),br=exp(-dot(q-vec2(-.34,-.38),q-vec2(-.34,-.38))*22.);
float a=(an*.62+br*.7+.07)*f;o=vec4(vec3(.86,1.,.97)*a,a);}`;

function cargar(n) {
  return new Promise((si, no) => {
    const lee = () => { const i = new Image(); i.onload = () => si(i); i.onerror = no; i.src = window.FM[n]; };
    if (window.FM && window.FM[n]) return lee();
    const s = document.createElement('script'); s.src = 'vivo/' + n + '.js'; s.onload = lee; s.onerror = no; document.head.append(s);
  });
}
const llega = im => im.complete && im.naturalWidth ? Promise.resolve() : new Promise(si => im.addEventListener('load', si, { once: true }));
function programa(gl, v, f) {
  const p = gl.createProgram();
  [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([k, s]) => {
    const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x);
  });
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; return { p, u: k => u[k] !== undefined ? u[k] : (u[k] = gl.getUniformLocation(p, k)) };
}

/* Un lienzo que solo cubre lo que se ve y se recoloca en el mismo cuadro en que se pinta. */
class Escena {
  constructor(caja, antesDe, frag, conf) {
    this.caja = caja; this.frag = frag; this.conf = conf; this.cv = null; this.antesDe = antesDe;
    this.v = visible(caja, '200px'); this.escala = 1; this.lento = 0; this.clave = '';
    this.f = (t, dt) => this.pinta(t, dt); tareas.add(this.f);
    alMedir.push(() => { this.rect = null; });
  }
  async abre(clave) {
    this.clave = clave; this.listo = false;
    const viejo = this.cv, c = this.c = this.conf[clave];
    const cv = document.createElement('canvas'); cv.className = 'agua'; cv.setAttribute('aria-hidden', 'true');
    try {
      const gl = cv.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) return;
      this.gl = gl; this.pr = programa(gl, VS, this.frag); this.pb = c.burbujas && programa(gl, BV, BF);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      // cada textura empieza transparente (se ve la imagen de abajo) y se llena con esa misma imagen cuando llega
      const texs = c.tex.map((_, i) => {
        const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return x;
      });
      const sube = (i, im) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); };
      const fotos = $$(c.fotos); this.puestas = [];
      const trae = async i => {
        const im = fotos[i];
        if (im) {
          await llega(im); if (this.clave !== clave) return;
          // sin servidor el navegador no deja leer la imagen: se usa su copia en vivo/
          try { sube(i, im); } catch (e) { sube(i, await cargar(c.tex[i])); }
          this.texAncho = im.naturalWidth; this.puestas[i] = true;
        } else sube(i, await cargar(c.tex[i]));
      };
      const pedidas = c.tex.map((_, i) => trae(i).catch(() => {}));
      await Promise.race(fotos.map((_, i) => pedidas[i].then(() => this.puestas[i] || new Promise(() => {}))));
      if (this.clave !== clave) return;
      this.vq = gl.createVertexArray(); gl.bindVertexArray(this.vq); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (this.pb) { this.vb = gl.createVertexArray(); gl.bindVertexArray(this.vb); this.bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); }
      cv.addEventListener('webglcontextlost', () => { this.listo = false; cv.classList.remove('lista'); });
      this.antesDe.before(cv); this.cv = cv; this.listo = true; this.recien = true;
      if (viejo) viejo.remove();
      c.inicia && c.inicia(this);
    } catch (e) { this.listo = false; cv.remove(); }
  }
  pinta(t, dt) {
    if (!this.v.si) return;
    const clave = mqCel.matches ? 'cel' : 'pc';
    if (clave !== this.clave) { if (this.cv) this.cv.classList.remove('lista'); this.abre(clave); return; }
    if (!this.listo) return;
    // en equipos lentos baja la resolución antes que los cuadros
    if (dt > .024) this.lento++; else this.lento = Math.max(0, this.lento - .5);
    if (this.lento > 40 && this.escala > .5) { this.escala *= .8; this.lento = 0; }
    const { gl, cv, c, pr } = this, L = c.lado, k = ancho / L[0], H = L[1] * k, r = this.caja.getBoundingClientRect(), y0 = r.top + (c.y || 0) * k;
    const vh = innerHeight, alto = Math.round(Math.min(H, vh + 240)), top = Math.round(clamp(-y0 - 120, 0, H - alto));
    const px = Math.min(devicePixelRatio || 1, 3) * this.escala, W = Math.round(ancho * px), A = Math.round(alto * px);
    if (cv.width !== W || cv.height !== A) { cv.width = W; cv.height = A; cv.style.height = alto + 'px'; }
    cv.style.transform = `translateY(${top + (c.y || 0) * k}px)`;
    gl.viewport(0, 0, W, A); gl.useProgram(pr.p);
    const u = pr.u, K = W / L[0];
    const com = q => { gl.uniform2f(q('uLado'), L[0], L[1]); gl.uniform1f(q('uK'), K); gl.uniform1f(q('uTop'), top / k); gl.uniform1f(q('uAlto'), A); };
    com(u); gl.uniform1f(u('t'), t); gl.uniform1f(u('s'), c.s); gl.uniform1f(u('uLod'), Math.max(0, Math.log2(this.texAncho / W) - .25));
    c.tex.forEach((_, i) => gl.uniform1i(u(c.nom[i]), i));
    gl.uniform4fv(u('uLan'), c.lancha); gl.uniform1f(u('uMar'), c.mar);
    const an = [Math.sin(t * .87) * c.s, (2.6 * Math.sin(t * .87 + 1) + 1.1 * Math.sin(t * 1.61)) * c.s, .0052 * Math.sin(t * .87 - .4) + .0022 * Math.sin(t * 1.33)];
    gl.uniform3fv(u('uMov'), an);
    c.pasa(gl, u, t, dt, y0, k);
    gl.disable(gl.BLEND); gl.bindVertexArray(this.vq); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.pb) {
      const d = c.burbujas(t, dt); gl.useProgram(this.pb.p); com(this.pb.u); gl.bindVertexArray(this.vb); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, d.length / 4);
    }
    if (this.recien) { this.recien = false; cv.classList.add('lista'); }
  }
}

/* ---------- el róbalo del inicio y su sedal ---------- */
const tiron = { x: 0, y: 0 };            // lo que la punta de la caña cede, en px del diseño
let marListo = () => false;
(() => {
  const pez = $('.pez-hero'), KT = [0, .1, .2, .32, .46, .6, .77, 1], KX = [0, -5, 2, -8, 3, -2, 1, 0], KY = [0, 10, -3, 14, -4, 4, -1, 0], KR = [0, .35, -.2, .5, -.3, .15, -.06, 0];
  const cam = { pc: { p: $('.sedal.solo-pc path'), a: [752, 523], b: [748, 660], c: [690, 850], d: [664, 984], caja: [656, 796, 640, 307], s: 1 },
    cel: { p: $('.sedal.solo-cel path'), a: [107, 545], b: [105, 620], c: [62, 700], d: [35, 766], caja: [30, 664, 336, 161], s: .5 } };
  const f = { x: 0, y: 0, vx: 0, vy: 0, toma: null };
  const v = visible(pez);
  pez.addEventListener('dragstart', e => e.preventDefault());
  pez.addEventListener('pointerdown', e => { f.toma = { x: e.clientX, y: e.clientY, ox: f.x, oy: f.y }; pez.setPointerCapture(e.pointerId); });
  pez.addEventListener('pointermove', e => {
    if (!f.toma) return; const u = uE(), lim = 170 * cam[mqCel.matches ? 'cel' : 'pc'].s;
    const dx = (e.clientX - f.toma.x) / u + f.toma.ox, dy = (e.clientY - f.toma.y) / u + f.toma.oy, l = Math.hypot(dx, dy) || 1, q = lim * Math.tanh(l / lim) / l;
    f.x = dx * q; f.y = dy * q; f.vx = f.vy = 0;
  });
  ['pointerup', 'pointercancel'].forEach(n => pez.addEventListener(n, () => { f.toma = null; }));
  if (quieto) return;
  tareas.add((t, dt) => {
    if (!v.si) return;
    const c = cam[mqCel.matches ? 'cel' : 'pc'], q = (t % 5.6) / 5.6; let i = 0; while (i < 6 && q > KT[i + 1]) i++;
    let e = (q - KT[i]) / (KT[i + 1] - KT[i]); e = e * e * (3 - 2 * e); const m = A => A[i] + (A[i + 1] - A[i]) * e;
    if (!f.toma) { f.vx += (-f.x * 46 - f.vx * 5) * dt; f.vy += (-f.y * 46 - f.vy * 5) * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
    const x = m(KX) * c.s + f.x, y = m(KY) * c.s + f.y, g = m(KR) + f.y * -.03 / c.s, u = uE();
    pez.style.transform = `translate(${(x * u).toFixed(2)}px,${(y * u).toFixed(2)}px) rotate(${g.toFixed(3)}deg)`;
    // la boca, girada alrededor del centro del pez
    const cx = c.caja[0] + c.caja[2] / 2, cy = c.caja[1] + c.caja[3] / 2, a = g * Math.PI / 180, dx = c.d[0] - cx, dy = c.d[1] - cy;
    const bx = cx + dx * Math.cos(a) - dy * Math.sin(a) + x, by = cy + dx * Math.sin(a) + dy * Math.cos(a) + y;
    const L = 20 * c.s; tiron.x = marListo() ? L * .5 * Math.tanh((bx - c.d[0]) * .2 / L) : 0; tiron.y = marListo() ? L * Math.tanh((by - c.d[1]) * .32 / L) : 0;
    const ax = c.a[0] + tiron.x, ay = c.a[1] + tiron.y, floj = -(by - c.d[1]) * .35, N = 2.2 * c.s * Math.sin(t * 9) * Math.max(0, m(KY)) / 14;
    c.p.setAttribute('d', `M${ax} ${ay} C${c.b[0] + tiron.x + floj * .5 + N} ${c.b[1] + tiron.y} ${c.c[0] + (bx - c.d[0]) * .7 + floj - N} ${c.c[1] + (by - c.d[1]) * .5} ${bx} ${by}`);
  });
  const sello = $('.sello');
  const cae = () => sello.animate([
    { offset: 0, opacity: 0, translate: '0 -48px', rotate: '-9deg', scale: 1.9, filter: 'blur(3px)', easing: 'cubic-bezier(.55,0,.9,.45)' },
    { offset: .24, opacity: 1, translate: '0 -30px', rotate: '-5.5deg', scale: 1.55, filter: 'blur(1.5px)', easing: 'cubic-bezier(.5,.2,.9,.6)' },
    { offset: .45, translate: '0 0', rotate: '.8deg', scale: .93, filter: 'blur(0)', easing: 'cubic-bezier(.2,.7,.3,1)' },
    { offset: .68, rotate: '-.3deg', scale: 1.02 }, { offset: 1, opacity: 1, translate: '0 0', rotate: '0deg', scale: 1, filter: 'blur(0)' }], { duration: 900, delay: 800, fill: 'backwards' });
  alVer(sello, cae, .6);
})();

/* ---------- mar y noche ---------- */
if (!quieto) {
  const baj = $('.bajada'), fin = $('.fin'), ondas = Array.from({ length: 6 }, () => [0, -9999, 9]); let turno = 0, soltadas = [];
  const marConf = (o) => {
    const s = o.s, [W, H] = o.lado; let B = [];
    const nace = (b, q) => { const c = o.col[Math.floor(Math.random() * o.col.length)]; b.x = c[0] + (Math.random() - .5) * c[2]; b.y = q ? o.mar + Math.random() * (c[1] - o.mar) : c[1]; b.y1 = b.y; b.r = (1.6 + Math.random() ** 2 * 5) * (s < 1 ? .55 : 1); b.v = (34 + b.r * 7) * (s < 1 ? .6 : 1); b.f = Math.random() * 9; return b; };
    for (let i = 0; i < o.nb; i++) B.push(nace({}, true));
    return { ...o,
      burbujas(t, dt) {
        soltadas = soltadas.filter(b => b.y > o.mar + 6 * s);
        const T = B.concat(soltadas), d = new Float32Array(T.length * 4);
        T.forEach((b, i) => {
          b.y -= b.v * dt; if (b.y < o.mar + 5 * s && i < B.length) nace(b, false);
          d[i * 4] = b.x + Math.sin(t * 1.6 + b.f) * 7 * s + Math.sin(t * 4 + b.f) * 1.5 * s; d[i * 4 + 1] = b.y; d[i * 4 + 2] = b.r;
          d[i * 4 + 3] = clamp((b.y - o.mar) / (40 * s), 0, 1) * clamp((b.y1 - b.y) / (60 * s) + (soltadas.includes(b) ? 1 : 0), 0, 1) * .85;
        });
        return d;
      },
      pasa(gl, u, t, dt) {
        gl.uniform3fv(u('uCorte'), o.corte); gl.uniform1f(u('uPiso'), o.piso); gl.uniform2fv(u('uSol'), o.sol); gl.uniform4fv(u('uCana'), o.cana); gl.uniform2f(u('uTira'), tiron.x, tiron.y);
        const G = new Float32Array(32).fill(1), D = new Float32Array(16); for (let i = 0; i < 8; i++) G[i * 4 + 1] = -9999;
        o.cardumen.forEach((c, i) => { G.set(c.slice(0, 4), i * 4); const w = c[4]; D[i * 2] = (Math.sin(t * .42 + w) * 13 + Math.sin(t * .9 + w * 2) * 5) * s; D[i * 2 + 1] = (Math.sin(t * .6 + w * 1.7) * 6 + Math.sin(t * 1.3 + w) * 2) * s; });
        gl.uniform4fv(u('G'), G); gl.uniform2fv(u('D'), D);
        const R = new Float32Array(18); ondas.forEach((r, i) => { r[2] += dt; R.set(r, i * 3); }); gl.uniform3fv(u('R'), R);
      } };
  };
  const mar = new Escena(baj, $('.hero'), MAR, {
    pc: marConf({ lado: [1440, 3978], s: 1, mar: 733, piso: 3230, corte: [1989, 3978, 3979], fotos: '.scene.solo-pc img', tex: ['pc0', 'pc1', 'pcm'], nom: ['T0', 'T1', 'M'], sol: [830, 350], cana: [752, 527, 975, 583], lancha: [1100, 625, 400, 190], nb: 58,
      col: [[700, 1130, 90], [215, 1500, 70], [1400, 1950, 80], [770, 2700, 120], [500, 3820, 90], [930, 3800, 60], [60, 2500, 90], [1330, 3300, 90]],
      cardumen: [[878, 3473, 74, 60, 0], [1027, 3437, 132, 74, .5], [1085, 1505, 150, 90, 2], [1255, 1530, 110, 110, 2.5], [1385, 1650, 150, 105, 3], [1220, 1772, 120, 95, 3.6], [668, 2310, 190, 85, 5], [780, 2455, 150, 112, 5.6]] }),
    cel: marConf({ lado: [390, 3683], s: .5, mar: 640, piso: 3290, corte: [1228, 2456, 3683], fotos: '.scene.solo-cel img', tex: ['cel0', 'cel1', 'cel2', 'celm'], nom: ['T0', 'T1', 'T2', 'M'], sol: [172, 300], cana: [107, 546, 213, 572], lancha: [285, 600, 185, 95], nb: 34,
      col: [[78, 860, 30], [370, 2880, 24], [140, 3560, 40], [20, 1700, 24], [300, 3560, 40], [365, 1500, 26]],
      cardumen: [[185, 3394, 34, 26, 0], [249, 3414, 34, 26, .5], [275, 2380, 76, 62, 2], [345, 2538, 72, 48, 3]] })
  });
  marListo = () => mar.listo && !mar.recien && mar.puestas[0];
  // al pasar la mano por el agua quedan ondas; al tocarla salen burbujas
  let ux = 0, uy = 0;
  const enMar = e => { const r = baj.getBoundingClientRect(), k = uE(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  baj.addEventListener('pointermove', e => {
    const [x, y] = enMar(e), m = mqCel.matches ? .5 : 1; if (Math.hypot(x - ux, y - uy) < 70 * m) return; ux = x; uy = y;
    const r = ondas[turno++ % 6]; r[0] = x; r[1] = y; r[2] = 0;
  }, { passive: true });
  baj.addEventListener('pointerdown', e => {
    const [x, y] = enMar(e), c = mqCel.matches; if (y < (c ? 640 : 733) || soltadas.length > 60) return;
    for (let i = 0; i < 12; i++) { const r = (1.6 + Math.random() * 5) * (c ? .55 : 1); soltadas.push({ x: x + (Math.random() - .5) * 46 * (c ? .5 : 1), y: y + (Math.random() - .5) * 40 * (c ? .5 : 1), y1: y, r, v: (60 + r * 12) * (c ? .6 : 1), f: Math.random() * 9 }); }
  });
  const noche = o => ({ ...o, nom: ['T0'], pasa(gl, u) { gl.uniform2fv(u('uFar'), o.farol); gl.uniform3fv(u('uLuna'), o.luna); } });
  new Escena(fin, $('.fin-txt'), NOCHE, {
    pc: noche({ lado: [1440, 580], s: 1, mar: 364, fotos: '.fin img.solo-pc', tex: ['noche-pc'], lancha: [1070, 340, 300, 150], farol: [1219, 268], luna: [841, 130, 34] }),
    cel: noche({ lado: [390, 640], y: -60, s: .55, mar: 455, fotos: '.fin>img.solo-cel', tex: ['noche-cel'], lancha: [240, 440, 160, 82], farol: [328.5, 397], luna: [0, 0, 0] })
  });
}

/* ---------- peces: el cuerpo ondula de la cabeza a la cola ---------- */
class Pez {
  constructor(caja, o) {
    this.caja = caja; this.img = $('img', caja); this.o = o; this.v = visible(caja, '60px'); this.fase = Math.random() * 9; this.x = this.y = 0; this.brio = 0;
    this.cv = document.createElement('canvas'); this.cv.setAttribute('aria-hidden', 'true'); this.c = this.cv.getContext('2d');
    this.t0 = Math.random() * 4; alMedir.push(() => { this.w = 0; });
    tareas.add((t, dt) => this.pinta(t, dt));
  }
  mide() {
    const w = this.img.offsetWidth, h = this.img.offsetHeight; if (!w || !this.img.naturalWidth) return false;
    const p = Math.ceil(w * .05); this.w = w; this.h = h; this.p = p;
    this.cv.width = Math.round((w + 2 * p) * dpr); this.cv.height = Math.round((h + 2 * p) * dpr);
    Object.assign(this.cv.style, { left: this.img.offsetLeft - p + 'px', top: this.img.offsetTop - p + 'px', width: w + 2 * p + 'px', height: h + 2 * p + 'px' });
    if (!this.cv.parentNode) this.caja.append(this.cv);
    return true;
  }
  pinta(t, dt) {
    if (!this.v.si || !this.img.complete) return;
    if (!this.w && !this.mide()) return;
    const o = this.o;
    if (o.nada) { // vaivén de la nota y escape cuando se acerca la mano
      const n = o.nada, a = t + this.t0, u = uE() * (mqCel.matches ? .5 : 1), r = this.caja.getBoundingClientRect();
      const dx = r.left + r.width / 2 - puntero.x, dy = r.top + r.height / 2 - puntero.y, q = Math.max(0, 1 - Math.hypot(dx / (r.width * .5 + 60), dy / (r.height * .5 + 60)));
      this.brio += ((q > 0 ? 1 : 0) - this.brio) * Math.min(1, dt * (q > 0 ? 5 : 1.4));
      this.x += (-this.brio * 26 * u - this.x) * Math.min(1, dt * 2.6); this.y += (Math.sign(dy || 1) * this.brio * 7 * u - this.y) * Math.min(1, dt * 2.6);
      this.caja.style.transform = `translate(${(n[0] * u * Math.sin(TAU * a / n[2]) + this.x).toFixed(2)}px,${(n[1] * u * Math.sin(TAU * a / n[2]) + this.y).toFixed(2)}px) rotate(${(n[3] * Math.sin(TAU * a / n[4])).toFixed(3)}deg)`;
    }
    this.fase += dt * (o.ritmo || 3.4) * (1 + this.brio * 1.7);
    const { c, img, w, h, p } = this, W = Math.round(w * dpr), H = h * dpr, P = Math.round(p * dpr), nw = img.naturalWidth, nh = img.naturalHeight;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height);
    const A = (o.amp || .05) * (1 + this.brio * .35), K = 4.6, bl = Math.max(2, Math.round(W / 280)), N = Math.ceil(W / bl) + 4; let s = 0; const luz = [];
    for (let i = 0; i < N && s < 1; i++) {
      const am = A * (.1 + .9 * s * s), fa = K * s - this.fase, z = am * Math.sin(fa), dz = am * K * Math.cos(fa) + A * 1.8 * s * Math.sin(fa);
      const ds = bl / W * Math.sqrt(1 + dz * dz), e = 1 + z * .5, hh = H * e, y = P + (H - hh) / 2 + z * H * .28;
      const sx = s * nw, sw = Math.min(nw - sx, ds * nw); if (sw <= 0) break;
      c.drawImage(img, sx, 0, sw, nh, P + i * bl, y, bl * sw / (ds * nw), hh);
      if (i % 14 === 0) luz.push([i * bl / W, dz]); s += ds;
    }
    const g = c.createLinearGradient(P, 0, P + W, 0); // luz que corre por el costado al doblarse
    luz.forEach(([q, d]) => g.addColorStop(clamp(q, 0, 1), d > 0 ? `rgba(255,255,255,${Math.min(.1, d * .5).toFixed(3)})` : `rgba(4,20,40,${Math.min(.15, -d * .7).toFixed(3)})`));
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(P, 0, W, this.cv.height); c.globalCompositeOperation = 'source-over';
    if (!this.ya) { this.ya = true; this.caja.classList.add('viva'); }
  }
}
if (!quieto) {
  // [x, y, segundos, giro, segundos], de las notas del diseño
  const N = [[16, -6, 9.6, .8, 7.4], [-12, 5, 8.8, -.9, 6.9], [-10, -5, 8.1, 1, 6.3], [9, 5, 8.4, -1.1, 6.6], [-9, 3, 7.3, 1.1, 5.7], [8, -4, 7.8, -1.2, 6.1], [6, -3, 7, 1.3, 5.5], [5, 3, 6.4, -1.4, 5], [5, -2.5, 6.7, 1.4, 5.3], [-4.5, 2.5, 6, -1.5, 4.7], [4, 2.5, 6.2, 1.6, 4.9], [-3.5, -2, 5.4, -1.8, 4.3]];
  $$('.guia .nado').forEach((e, i) => new Pez(e, { nada: N[i], ritmo: 2.6 + i * .28, amp: i ? .055 : .036 }));
  new Pez($('.pez-hero'), { ritmo: 4.2, amp: .05 });
  $$('.lamina .nado,.semana .nado').forEach(e => new Pez(e, { ritmo: 2.8, amp: .042 }));
}

/* ---------- la salida: la ruta se graba y el teléfono la va contando ---------- */
(() => {
  const carta = $('.carta'), ps = $$('svg path', carta), cs = $$('svg circle', carta), pins = $$('.pin', carta), tel = $('.tel');
  if (quieto) return;
  const cif = $$('.cifras b', tel), fijo = cif.map(b => b.textContent), caps = $$('.cap', tel), pares = $$('.par b', tel), L = ps[0].getTotalLength();
  const picos = cs.slice(0, 9), donde = picos.map(c => { let m = 0, d = 1e9; for (let i = 0; i <= 400; i++) { const p = ps[0].getPointAtLength(L * i / 400), q = Math.hypot(p.x - c.cx.baseVal.value, p.y - c.cy.baseVal.value); if (q < d) { d = q; m = i / 400; } } return m; });
  const NS = 'http://www.w3.org/2000/svg', bote = document.createElementNS(NS, 'circle'); bote.setAttribute('r', 13); bote.setAttribute('fill', '#fff'); bote.setAttribute('stroke', '#086f64'); bote.setAttribute('stroke-width', 6);
  const pinEn = [[0, 0], [3, 1], [5, 2]]; // captura, tarjeta
  const orig = (c, q) => { c.style.transformBox = 'fill-box'; c.style.transformOrigin = '50% 50%'; c.style.transform = `scale(${q})`; };
  ps.forEach(p => { p.style.strokeDasharray = L; p.style.strokeDashoffset = L; }); picos.forEach(c => orig(c, 0));
  pins.forEach(p => { p.style.opacity = 0; }); caps.forEach(p => { p.style.opacity = 0; }); pares.forEach(p => { p.style.opacity = 0; });
  const cuenta = (k, n, e) => { const m = Math.round(321 * k); cif[0].textContent = `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; cif[1].textContent = (6.8 * k).toFixed(1).replace('.', ',') + ' km'; cif[2].textContent = n; cif[3].textContent = e; };
  cuenta(0, 0, 0);
  const salta = (el, de) => { el.style.opacity = ''; el.animate([{ opacity: 0, transform: de }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,1.3,.4,1)' }); };
  alVer(carta, () => {
    let n = 0; $('svg', carta).append(bote);
    correr(6.5, k => {
      const e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, p = ps[0].getPointAtLength(L * e); ps.forEach(x => { x.style.strokeDashoffset = L * (1 - e); });
      bote.setAttribute('cx', p.x); bote.setAttribute('cy', p.y);
      while (n < 9 && e >= donde[n] - .002) {
        const c = picos[n]; c.style.transform = ''; c.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.7)', offset: .5 }, { transform: 'scale(1)' }], { duration: 460, easing: 'ease-out' });
        const q = pinEn.find(x => x[0] === n); if (q) { salta(pins[q[1]], 'translateY(14px) scale(.8)'); salta(caps[q[1]], 'translateX(24px)'); }
        n++;
      }
      cuenta(e, n, n > 5 ? 3 : n > 3 ? 2 : n ? 1 : 0);
    }, () => {
      cif.forEach((b, i) => { b.textContent = fijo[i]; }); ps.forEach(x => { x.style.strokeDasharray = x.style.strokeDashoffset = ''; });
      pares.forEach((b, i) => setTimeout(() => salta(b, 'translateX(14px)'), i * 140));
      bote.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400 }).onfinish = () => bote.remove();
    });
  }, .3);
})();

/* ---------- comunidad ---------- */
const alterna = (b, f) => b.addEventListener('click', () => { const s = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', s); f(s); });
const late = e => { e.classList.remove('late'); void e.getBoundingClientRect(); e.classList.add('late'); };
alterna($('#seguir'), s => { $('#seguir').textContent = s ? 'Siguiendo' : 'Seguir'; });
alterna($('#gusta'), s => { $('#gusta em').textContent = (s ? 25 : 24) + ' me gusta'; if (s) late($('#gusta svg')); });
alterna($('#votar'), s => { $('#votos').textContent = (s ? 32 : 31) + ' votos'; $('#votar').textContent = s ? 'Quitar voto' : 'Votar'; if (s) { $('#votos').style.transformOrigin = '0 50%'; late($('#votos')); } });
const crece = (e, eje, o) => e.animate([{ transform: `scale${eje}(0)` }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards', ...o });
if (!quieto) {
  const b = $('.barra .t i'); b.style.transformOrigin = '0 50%'; alVer(b.parentNode, () => crece(b, 'X', { duration: 1300 }), 1);
}

/* ---------- el mapa ---------- */
(() => {
  const golfo = $('.golfo'), svg = $('svg.m', golfo), [veda, rampa, marina, tienda] = $$('.marca', golfo), [luna, local] = $$('.w'), li = $$('.lista li');
  $('path', svg).classList.add('veda');
  [[rampa, marina], [tienda, local], [luna], [veda], []].forEach((g, i) => {
    const f = s => { li[i].classList.toggle('ve', s); g.forEach(e => e.classList.toggle('ve', s)); };
    li[i].addEventListener('pointerenter', () => f(true)); li[i].addEventListener('pointerleave', () => f(false));
  });
  if (!quieto) {
    const ms = [veda, rampa, marina, tienda]; ms.forEach(m => { m.style.visibility = 'hidden'; });
    alVer(golfo, () => ms.forEach((m, i) => { m.style.visibility = ''; m.animate([{ opacity: 0, transform: 'translateY(-46px)' }, { opacity: 1, transform: 'translateY(0)', offset: .55, easing: 'ease-out' }, { transform: 'translateY(-7px)', offset: .75, easing: 'ease-in' }, { transform: 'none' }], { duration: 760, delay: 150 + i * 170, fill: 'backwards', easing: 'cubic-bezier(.5,0,.9,.6)' }); }), .35);
    // la marea baja hasta la hora de ahora
    const o = $('circle', luna.children[1]), c = $('path', luna.children[1]), T = c.getTotalLength(); let fin = 0; for (let i = 0; i < 300; i++) if (c.getPointAtLength(T * i / 300).x < 54) fin = i / 300;
    alVer(luna, () => correr(1.8, k => { const e = 1 - (1 - k) ** 3, p = c.getPointAtLength(T * fin * e); o.setAttribute('cx', p.x); o.setAttribute('cy', p.y); }), .8);
  }
  // Cómo llegar: de la rampa a la tienda, sobre el mapa
  const NS = 'http://www.w3.org/2000/svg'; let g = null;
  alterna($('#llegar'), s => {
    if (g) { g.remove(); g = null; } tienda.classList.toggle('ve', s); if (!s) return;
    [rampa, tienda].forEach(m => { m.style.visibility = ''; m.getAnimations().forEach(x => x.finish()); });
    const r = svg.getBoundingClientRect(), k = 1440 / r.width, en = (e, fx, fy) => { const q = e.getBoundingClientRect(); return [(q.left + q.width * fx - r.left) * k, (q.top + q.height * fy - r.top) * k]; };
    const a = en(rampa, .5, 0), cel = mqCel.matches, b = en(tienda, .5, cel ? 1 : 0), d = cel ? `M${a} C${a[0]} ${a[1] - 45} ${b[0]} ${b[1] + 45} ${b}` : `M${a} C${a[0] + 10} ${a[1] - 70} ${b[0] - 90} ${b[1] - 90} ${b}`;
    g = document.createElementNS(NS, 'g'); g.innerHTML = `<path d="${d}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#f58a2c" stroke-width="5" stroke-linecap="round"/><circle cx="${a[0]}" cy="${a[1]}" r="8" fill="#fff" stroke="#f58a2c" stroke-width="4"/>`; svg.append(g);
    const mio = g;
    if (!quieto) $$('path', g).forEach(p => { const L = p.getTotalLength(); p.animate([{ strokeDasharray: L, strokeDashoffset: L }, { strokeDasharray: L, strokeDashoffset: 0 }], { duration: 1300, easing: 'cubic-bezier(.5,0,.2,1)' }); });
    const q = golfo.getBoundingClientRect(), y = tienda.getBoundingClientRect().top; if (y < 60) scrollTo({ top: scrollY + q.top - 20, behavior: quieto ? 'auto' : 'smooth' });
    alMedir.push(() => mio.remove());
  });
})();

/* ---------- récords, rangos y trofeos ---------- */
if (!quieto) {
  $$('.pod').forEach(p => { const i = $('.f img', p); i.style.opacity = 0; alVer(p, () => { i.style.opacity = ''; i.animate([{ opacity: 0, transform: 'translateX(22%) rotate(-3deg)' }, { opacity: 1, offset: .4 }, { transform: 'translateX(-2%) rotate(1deg)', offset: .75 }, { opacity: 1, transform: 'none' }], { duration: 1200, easing: 'cubic-bezier(.2,.7,.2,1)' }); }, .4); });
  const esc = $('.esc'), bs = $$('i', esc); bs.forEach(b => { b.style.visibility = 'hidden'; });
  alVer(esc, () => bs.forEach((b, i) => { b.style.visibility = ''; const cel = mqCel.matches; b.style.transformOrigin = cel ? '0 50%' : '50% 100%'; crece(b, cel ? 'X' : 'Y', { duration: 620, delay: i * 85, easing: 'cubic-bezier(.2,1.25,.4,1)' }); }), .25);
  $$('.mis .t i').forEach(b => { b.style.transformOrigin = '0 50%'; alVer(b.parentNode, () => crece(b, 'X', { duration: 1100, delay: 150 }), 1); });
  $$('.nicho').forEach(n => {
    const i = $('img', n);
    n.addEventListener('pointermove', e => { const r = n.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; i.style.transform = `rotateY(${x * 38}deg) rotateX(${-y * 20}deg) scale(1.06)`; });
    ['pointerleave', 'pointercancel'].forEach(k => n.addEventListener(k, () => { i.style.transform = ''; }));
  });
}

/* ---------- privacidad ---------- */
(() => {
  const ops = $$('.op'), sw = $('.sw'), ruta = $('.ruta'); let antesSi = false;
  const elige = (i, foco) => {
    ops.forEach((o, j) => { o.classList.toggle('si', i === j); o.setAttribute('aria-checked', i === j); o.tabIndex = i === j ? 0 : -1; }); if (foco) ops[i].focus();
    const solo = i === 1; if (solo && !ruta.classList.contains('no')) antesSi = sw.getAttribute('aria-checked') === 'true';
    ruta.classList.toggle('no', solo); sw.disabled = solo; sw.setAttribute('aria-checked', !solo && antesSi);
  };
  ops.forEach((o, i) => { o.addEventListener('click', () => elige(i)); o.addEventListener('keydown', e => { if (/^Arrow/.test(e.key)) { e.preventDefault(); elige(1 - i, true); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); elige(i); } }); });
  sw.addEventListener('click', () => { const s = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', s); antesSi = s; });
})();

addEventListener('resize', medir); medir();
if (document.fonts) document.fonts.ready.then(medir);
requestAnimationFrame(cuadro);
})();

// Finishing touches: light from the sky for the players, and a last pass that softens jagged edges.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function skyLight(renderer, { hemi, ground, sun, dir }) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 24), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(hemi) }, b: { value: new THREE.Color(ground) }, c: { value: new THREE.Color(sun) }, d: { value: new THREE.Vector3(...dir).normalize() } },
    vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 a,b,c,d;varying vec3 v;void main(){vec3 n=normalize(v);vec3 k=mix(b*.55,a*1.05,smoothstep(-.18,.3,n.y));k=mix(k,vec3(1.)*dot(a,vec3(.4)),.35*exp(-abs(n.y)*7.));k+=c*(pow(max(dot(n,d),0.),24.)*3.+pow(max(dot(n,d),0.),3.)*.35);gl_FragColor=vec4(k,1.);}' });
  s.add(new THREE.Mesh(g, m)); const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03); p.dispose(); g.dispose(); m.dispose(); return t;
}

// Finds hard steps in brightness and blends along them, plus a very light darkening toward the corners.
export const smoothPass = () => new ShaderPass({ uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 px;varying vec2 u;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=texture2D(tDiffuse,u).rgb,a=texture2D(tDiffuse,u+vec2(-.5,-.5)*px*1.6).rgb,b=texture2D(tDiffuse,u+vec2(.5,-.5)*px*1.6).rgb,c=texture2D(tDiffuse,u+vec2(-.5,.5)*px*1.6).rgb,d=texture2D(tDiffuse,u+vec2(.5,.5)*px*1.6).rgb;
 float lm=L(m),la=L(a),lb=L(b),lc=L(c),ld=L(d),lo=min(lm,min(min(la,lb),min(lc,ld))),hi=max(lm,max(max(la,lb),max(lc,ld)));vec3 o=m;
 if(hi-lo>max(.05,hi*.11)){vec2 g=vec2((lc+ld)-(la+lb),(la+lc)-(lb+ld));float r=max((la+lb+lc+ld)*.03,.008);g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*px;
  vec3 p=.5*(texture2D(tDiffuse,u+g*(1./3.-.5)).rgb+texture2D(tDiffuse,u+g*(2./3.-.5)).rgb),q=p*.5+.25*(texture2D(tDiffuse,u-g*.5).rgb+texture2D(tDiffuse,u+g*.5).rgb);float l=L(q);o=(l<lo||l>hi)?p:q;}
 vec2 v=u-.5;gl_FragColor=vec4(o*(1.-.32*dot(v,v)),1.);}` });

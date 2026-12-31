/** The painted look: patterns for wood, tile, stone, cloth, skin and leaves, with a soft edge of light. */
import * as THREE from 'three';
import { BUMP, CLOUDS, NOISE } from './shaders';

export type Uni = Record<string, THREE.IUniform>;
export type Swap = [string, string][];
/** Adds our own code to one of the ready made materials. */
export function patch(m: THREE.Material, u: Uni, vert: Swap, frag: Swap, head: string, fhead: string) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = `${head}\n${s.vertexShader}`; s.fragmentShader = `${fhead}\n${s.fragmentShader}`; for (const [a, b] of vert) s.vertexShader = s.vertexShader.replace(a, b); for (const [a, b] of frag) s.fragmentShader = s.fragmentShader.replace(a, b); };
  m.customProgramCacheKey = () => head + fhead + JSON.stringify([vert, frag]); return m;
}

/** Everything built or worn. `rim` is the strength of the light along its edges. */
export function surface(u: Uni, rim: number, side: THREE.Side = THREE.FrontSide) {
  return patch(new THREE.MeshLambertMaterial({ vertexColors: true, side }), u, [
    ['#include <color_vertex>', '#include <color_vertex>\nvFx=aFx;vQ=uv;'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nif(aFx.y>0.){float w=uTime*2.3+position.x*.8+position.z*.6;transformed+=aFx.y*(vec3(.17,.05,.13)*sin(w)+vec3(.05,.03,.07)*sin(w*2.3+position.y*4.)+vec3(.05,0.,.03));}'],
  ], [
    ['#include <color_fragment>', `#include <color_fragment>
      vec3 c=diffuseColor.rgb;float K=vFx.z,hh=0.,gloss=0.,tight=30.;vec2 q=vQ;
      if(K<.5){}
      else if(K<1.5){float g=vn(vec2(q.x*26.,q.y*1.3)),g2=vn(vec2(q.x*7.,q.y*.6)+4.);c*=.74+.34*g+.2*g2;c*=1.-.35*smoothstep(.82,.95,vn(q*vec2(9.,1.1)+9.));hh=g*.006;}
      else if(K<2.5){vec2 t=vec2(q.x*2.3,q.y*2.6);float r=floor(t.y);t.x+=mod(r,2.)*.5;vec2 f=fract(t);float id=h21(vec2(floor(t.x),r)),gap=smoothstep(0.,.07,f.x)*smoothstep(1.,.93,f.x),lip=smoothstep(0.,.14,f.y);c*=(.72+.5*id)*mix(.45,1.,gap)*mix(.5,1.,lip);hh=(f.y*.05+gap*.02+sin(f.x*3.14)*.03);}
      else if(K<3.5){vec2 t=vec2(q.x/.95,q.y/.46);float r=floor(t.y);t.x+=mod(r,2.)*.5+h21(vec2(r,3.))*.3;vec2 f=fract(t);float id=h21(vec2(floor(t.x),r)),j=smoothstep(0.,.05,f.x)*smoothstep(1.,.95,f.x)*smoothstep(0.,.1,f.y)*smoothstep(1.,.9,f.y),g=vn(q*9.);c*=(.8+.32*id)*mix(.6,1.,j)*(.86+.28*g);c=mix(c,vec3(.13,.2,.06),smoothstep(.62,.85,vn(q*1.3)*.7+g*.35)*.45);hh=j*.03+g*.012;}
      else if(K<4.5){float g=vn(q*2.1),g2=vn(q*14.);c*=.88+.16*g+.08*g2;hh=g2*.006+g*.012;}
      else if(K<5.5){float g=sin(q.x*420.)*sin(q.y*420.);c*=.97+.05*g*(1.-smoothstep(3.,7.,length(vViewPosition)))+.06*(vn(q*22.)-.5);}
      else if(K<6.5){gloss=1.6;tight=46.;}
      else if(K<7.5){float g=fb(q*1.6),g2=vn(q*11.);c*=.62+.62*g+.16*g2;hh=g*.09+g2*.012;}
      else if(K<8.5){float g=vn(q*7.);c*=.75+.45*g;hh=g*.05;}
      else if(K<9.5){gloss=.13;tight=9.;}
      else if(K<10.5){float g=vn(vec2(q.x*90.,q.y*5.));c*=.8+.4*g;gloss=.42*g;tight=16.;}
      else if(K<11.5){float g=vn(q*38.);c*=.88+.2*g;hh=g*.0016;gloss=.3;tight=20.;}
      else if(K<12.5){gloss=2.4;tight=140.;}
      else{float g=vn(vec2(q.x*8.,q.y*1.1)),g2=vn(vec2(q.x*21.,q.y*3.));c*=.6+.5*g+.24*g2;hh=g*.06+g2*.02;}
      diffuseColor.rgb=c;`],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(hh!=0.)normal=bump(normal,-vViewPosition,hh*(1.-smoothstep(14.,60.,length(vViewPosition))));'],
    ['#include <emissivemap_fragment>', `{vec3 V=normalize(vViewPosition),L=normalize((viewMatrix*vec4(uSun,0.)).xyz);float ed=pow(1.-max(dot(normal,V),0.),3.),up=.35+.65*max((vec4(normal,0.)*viewMatrix).y,0.),to=pow(max(-dot(V,L),0.),2.);
      totalEmissiveRadiance+=vColor.rgb*vFx.x*uGlow*(vFx.x>.8?.86+.14*sin(uTime*7.+vQ.x*9.)*sin(uTime*4.3):1.)+(uHor*.55+uSunCol*(.25+to*.9)*(1.-uNight*.6))*ed*up*${rim.toFixed(2)}*(.35+diffuseColor.rgb);
      if(gloss>0.)totalEmissiveRadiance+=uSunCol*(vec3(.4)+diffuseColor.rgb)*pow(max(dot(normal,normalize(L+V)),0.),tight)*gloss*(1.-uNight*.75);
      if(K>8.5&&K<9.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.3,.08,.04)*(1.-uNight*.7);}`],
  ], 'attribute vec3 aFx;varying vec3 vFx;varying vec2 vQ;uniform float uTime;', `varying vec3 vFx;varying vec2 vQ;uniform float uTime,uGlow,uNight;uniform vec3 uSun,uSunCol,uHor;${NOISE}${BUMP}`);
}

const CUT = 'vec4 lf=texture2D(uLeaf,vQ);float la=lf.a*(1.+.22*max(0.,log2(max(length(dFdx(vQ)),length(dFdy(vQ)))*512.)));';
/** Leaves that let light through and move in the wind. */
export function leaves(u: Uni, inst: boolean, near: boolean) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.alphaToCoverage = near;
  return patch(m, u, [
    ['#include <color_vertex>', `#include <color_vertex>\nfloat gr=step(.5,aFx.y);${inst ? 'vColor.rgb*=mix(vec3(1.),iTint,gr);vec3 ip=instanceMatrix[3].xyz;' : 'vec3 ip=vec3(0.);'}vFx=aFx;vQ=uv;vCl=clouds(uWave,ip.xz${inst ? '' : '+position.xz'},uTime);`],
    ['#include <begin_vertex>', `#include <begin_vertex>\n{float gu=.55+.6*sin(uTime*.55+(ip.x+ip.z)*.03),sw=sin(uTime*1.3+ip.x*.3+position.y*.35)+.5*sin(uTime*2.3+ip.z*.4);transformed.xz+=gu*sw*vec2(.0045,.003)*pow(max(position.y,0.),${inst ? '1.7' : '1.2'});${near ? 'float fl=uTime*5.+dot(position,vec3(3.1,2.3,2.7))+ip.x;transformed+=aFx.y*gu*vec3(.05,.035,.045)*vec3(sin(fl),sin(fl*1.3),cos(fl*.9))*(aFx.z>19.?1.:.3);' : ''}}`],
  ], [
    ['#include <color_fragment>', `#include <color_fragment>\nif(vFx.z>19.){${CUT}if(la<.3)discard;diffuseColor.rgb*=min(lf.r/max(lf.a,.05),1.)*1.3;${near ? 'diffuseColor.a=clamp((la-.5)/max(fwidth(la),.001)+.5,0.,1.);' : 'if(la<.5)discard;'}}else if(vFx.z>12.5){float g=vn(vec2(vQ.x*8.,vQ.y*1.1)),g2=vn(vec2(vQ.x*21.,vQ.y*3.));diffuseColor.rgb*=.6+.5*g+.24*g2;}else if(vFx.z>7.5){diffuseColor.rgb*=.62+.6*vn(vQ*6.);}else if(vFx.z>6.5){float g=fb(vQ*2.2),g2=vn(vQ*14.);diffuseColor.rgb*=.55+.75*g+.16*g2;float up=(vec4(normalize(vNormal),0.)*viewMatrix).y;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.21,.05),smoothstep(.45,.9,up*.6+g*.7)*.55);}diffuseColor.rgb*=vCl;`],
    ['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'],
    ['#include <emissivemap_fragment>', 'if(vFx.y>.5){vec3 V=normalize(vViewPosition),L=normalize((viewMatrix*vec4(uSun,0.)).xyz);float to=pow(max(-dot(V,L),0.),3.);totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*(to*.85+.12)*(1.-uNight)*vec3(1.,1.05,.6);}'],
  ], `attribute vec3 aFx;${inst ? 'attribute vec3 iTint;' : ''}varying vec3 vFx;varying vec2 vQ;varying float vCl;uniform float uTime;uniform sampler2D uWave;${CLOUDS}`, `varying vec3 vFx;varying vec2 vQ;varying float vCl;uniform float uNight;uniform vec3 uSun,uSunCol;uniform sampler2D uLeaf;${NOISE}`);
}
/** Lets leaves cast leaf shaped shadows. */
export function leafShadow(u: Uni) {
  return patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), u, [['#include <begin_vertex>', '#include <begin_vertex>\nvK=aFx.z;vQ=uv;']], [['#include <map_fragment>', 'if(vK>19.&&texture2D(uLeaf,vQ).a<.45)discard;']], 'attribute vec3 aFx;varying float vK;varying vec2 vQ;', 'varying float vK;varying vec2 vQ;uniform sampler2D uLeaf;');
}

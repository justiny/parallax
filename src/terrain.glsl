uniform sampler2D field;
varying vec2 coords;
varying vec3 place;
varying float border;
float altitude(vec2 p){
  return dot(texture2D(field,p).rg,vec2(65.28,.255));
}
vec3 valley(vec3 color,vec3 dir,vec3 camera,float dist,float glare){
  if(dir.y>=-.012) return color;
  float top= max(0.,(camera.y-2.22)/-dir.y);
  float bottom=min(dist,(camera.y-.67)/-dir.y);
  if(top>=bottom) return color;
  // Integrate a low layer of wind-swept, backlit cloud between the ridges.
  float interval=(bottom-top)/9.;
  float trans=1.;
  vec3 result=vec3(0.);
  float d=top+interval*.46;
  for(int i=0;i<9;i++){
    vec3 pos=camera+dir*d;
    vec2 p=pos.xz*.089+vec2(.20,time*.00083);
    vec2 a=texture2D(noiseMap,p).rg;
    vec2 b=texture2D(noiseMap,p*5.3+pos.y*.073+a*.041).rg;
    vec2 c=texture2D(noiseMap,p*23.+b*.15).rg;
    float f=(a.r*.5+b.r*.32+c.r*.18);
    float ceiling=1.5+(f-.5)*1.57+(a.g-.5)*.26;
    float density=smoothstep(-.15,.22,ceiling-pos.y)*smoothstep(.21,.49,f);
    float t=exp(-interval*density*3.8);
    float light=smoothstep(1.12,1.94,pos.y+.13*(c.g-.5)+.26*(b.g-.5));
    vec3 vapor=mix(vec3(.11,.15,.24),vec3(.912,.70,.663),light);
    vapor+=vec3(.28,.12,.05)*glare*light;
    result+=trans*(1.-t)*vapor;
    trans*=t;
    d+=interval;
  }
  return color*trans+result;
}
void main(){
  if(border<=0.) discard;
  vec3 camera=eye-vec3(0.,R,0.);
  vec3 dir=normalize(place-camera);
  float dist=distance(camera,place);
  vec4 map=texture2D(field,coords);
  vec2 du=vec2(1./1536.,0.);
  float h=altitude(coords);
  vec2 gradient=vec2(altitude(coords+du.yx)-altitude(coords-du.yx),altitude(coords-du)-altitude(coords+du))/.0532;
  vec3 baseNormal=normalize(vec3(-gradient.x,1.,-gradient.y));
  vec2 st=place.xz+vec2(.46,.72)*h;
  vec2 fine=texture2D(noiseMap,st*.38).rg;
  vec2 rock=texture2D(noiseMap,st*1.84+fine*.53).rg;
  vec2 detail=texture2D(noiseMap,st*16.7+rock*.42+fine*.73).rg;
  vec2 stone=texture2D(noiseMap,vec2(st.x*23.,h*66.)+fine*.76+rock*.35).rg;
  vec2 grit=texture2D(noiseMap,st*106.+stone*.25).rg;
  float cracks=rock.g*.55+detail.g*.45;
  float textureGrain=dot(fine+rock+detail,vec2(.18,.154))-.5;
  vec3 N=normalize(baseNormal+vec3(rock.r-.52,textureGrain,detail.r-.5)*.68);
  float facing=dot(N,sun);
  float ao=.22+map.a*.78;
  float sunny=map.b*smoothstep(-.16,.71,facing);
  float slope=baseNormal.y+textureGrain*1.43+(stone.g+grit.r-1.)*.57;
  float snow=smoothstep(.76,.94,slope+clamp((h-2.79)*.36,-.6,.24));
  float albedo=mix(.155,.88,snow)*(.25+.61*cracks+.42*stone.g+.35*grit.r);
  vec3 ambient=vec3(.225,.34,.53)*ao*(.37+.63*clamp(N.y,0.,1.));
  vec3 direct=vec3(1.46,.73,.32)*sunny;
  vec3 color=(ambient+direct)*albedo+vec3(.004,.009,.023);
  float glare=pow(max(dot(dir,sun),0.),9.);
  float fog=1.-exp(-dist*.038*exp((2.75-h)*.31));
  vec3 haze=mix(vec3(.31,.38,.56),vec3(.99,.52,.31),glare);
  color=mix(color,haze,fog);
  color=valley(color,dir,camera,dist,glare);
  color+=glow(dir)*smoothstep(.3,5.,dist);
  color+=vec3(.077,.027,.013)*glare*smoothstep(1.,14.,dist);
  if(dist>12.){
    float blend=smoothstep(12.,34.,dist)*smoothstep(-.22,.03,dir.y);
    color=mix(color,sky(dir,camera.y,0.)*vec3(.91,.79,.79),blend*.66);
  }
  float alpha=(1.-smoothstep(11.,38.,camera.y))*smoothstep(0.,.09,border);
  gl_FragColor=vec4(color+grain(),alpha);
}

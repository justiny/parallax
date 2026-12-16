// Past-directed rays. Length unit = Schwarzschild radius, c = 1.
uniform sampler2D panorama, gas;
uniform float radius, clockTime, boost, fall, opacity, pixel;
uniform vec3 radial, rightAxis, vertical, gaze;
varying vec3 ray;
const float PI=3.141592654;
const float critical=2.598076211;

// Starlight is evaluated in the *escaped* direction, including multiple
// images. Use a compact source profile so the panorama can supply haze
// without limiting individual stars to the size of a 2K texel.
vec3 starlight(vec2 uv,float footprint){
  vec2 cell=uv*vec2(512.,256.);
  vec3 seed=fract(floor(cell).xyx*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  seed=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 offset=fract(cell)-(.18+seed.xy*.64);
  float spread=.0015+.18*footprint*footprint;
  float d2=dot(offset,offset);
  float flux=pow(seed.z,16.)*.0035/spread;
  return mix(vec3(.55,.74,1.),vec3(1.,.84,.62),seed.x)
    *flux*(exp(-.5*d2/spread)+.04*exp(-.05*d2/spread));
}

vec3 sky(vec3 d,float g,float footprint){
  vec2 uv=vec2(atan(d.z,d.x)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5);
  vec3 s=textureLod(panorama,uv,log2(max(1.,footprint*225.))).rgb;
  float sep=length(d+normalize(vec3(0.,.065,1.)));
  float source=.64*exp(-sep*sep*310000.)+.016*exp(-sep*105.);
  vec3 stars=s*s*1.05+s*.17+vec3(.47,.74,1.)*source+starlight(uv,footprint*70.);
  return (stars+vec3(.001,.002,.006))*mix(vec3(1.),vec3(.37,.72,1.45),smoothstep(1.,3.,g))*min(g*g,18.);
}

vec4 gasSample(vec3 a,float energy,float Lz,float lod){
  bool core=lod>=0.;
  float r=length(a.xz);
  if(r<3. || r>11.)return vec4(0.);
  float h=a.y/r;
  float omega=inversesqrt(2.*r*r*r);
  float az=atan(a.z,a.x)+clockTime*omega;
  float x=log(r);
  // Stretch eddies along the flow, wrapping continuously at 2 pi.
  vec2 flow=vec2(cos(az),sin(az));
  vec2 uv=vec2(x*1.6+h*5.,az/PI)+.34*flow;
  vec2 cloud=textureLod(gas,uv,max(2.,lod-2.)).rg;
  vec2 shear=textureLod(gas,uv*vec2(2.5,3.)+cloud*.21,max(2.,lod-1.)).rg;
  float emission=.65*cloud.x+.35*shear.x;
  if(core){
    vec2 strands=vec2(7.43*x,az*7.5/PI)+.39*cloud+.19*shear+.61*flow;
    vec2 fine=textureLod(gas,strands,lod).rg;
    vec2 wisps=textureLod(gas,strands*vec2(2.67,3.)+fine*.31,lod+1.4).rg;
    emission=max(.06,.29*emission+.47*fine.x+.24*wisps.x+.17*(wisps.y-.5));
  }
  float density=smoothstep(0.,.14,r-3.)*(1.-smoothstep(6.,11.,r));
  density*=.12+2.2*emission*emission;
  if(!core)density*=1.9;
  // g = nu_observer/nu_emitter for circular Schwarzschild orbits.
  float g=sqrt(1.-1.5/r)/max(.001,energy+boost*omega*Lz);
  float heat=pow(3./r,.75)*(.60+.67*emission);
  float temp=g*heat;
  vec3 color=mix(vec3(1.,.11,.016),vec3(1.,.46,.125),smoothstep(.12,.67,temp));
  color=mix(color,vec3(1.,.93,.78),smoothstep(.65,1.19,temp));
  color=mix(color,vec3(.58,.8,1.),smoothstep(1.22,2.1,temp));
  float power=pow(heat,3.)*pow(min(4.,g),4.)*(core?1.78:1.15)*(.05+1.8*emission);
  return vec4(color*power,density);
}

void integrate(vec4 sampleGas,float path,inout vec4 light){
  float alpha=1.-exp(-sampleGas.a*path);
  light.rgb+=light.a*alpha*sampleGas.rgb;
  light.a*=1.-alpha;
}

// Approximate the Gaussian column integral. Integrating over height
// avoids rows of dots where a single step can traverse the whole disk.
float column(float h){
  float z=clamp(h/.015,-3.,3.);
  return .0132934*tanh(1.128379*z*(1.+.08943*z*z));
}

void disk(vec3 p,vec3 q,float angle,float energy,float Lz,inout vec4 light){
  float h0=p.y/length(p),h1=q.y/length(q);
  if(min(h0,h1)>.046 || max(h0,h1)<-.046)return;
  float dl=length(q-p);
  float dh=h1-h0;
  float c0=column(h0),c1=column(h1);
  float depth=abs(dh)<.0001?dl*exp(-pow(abs(h0/.015),2.)):dl*clamp((c1-c0)/dh,0.,1.);
  if((h0<0.)!=(h1<0.)){
    float mid=p.y/(p.y-q.y);
    vec3 a=mix(p,q,mid);
    // Second-order radial correction for the chord of the bent ray.
    a+=normalize(a)*(.75*angle*angle*mid*(1.-mid));
    float grazing=dl/max(.001,abs(p.y-q.y));
    float cone=pixel*length(a-radial*radius)/length(a);
    float mip=log2(max(1.,1300.*cone*min(15.,grazing)));
    float front=depth*abs(c0)/max(.000001,abs(c0-c1));
    integrate(gasSample(mix(p,a,.5),energy,Lz,-1.),front,light);
    float thickness=min(9.,.20*length(a)*grazing);
    integrate(gasSample(a,energy,Lz,min(mip,7.)),thickness,light);
    integrate(gasSample(mix(a,q,.5),energy,Lz,-1.),depth-front,light);
  }else{
    integrate(gasSample(mix(p,q,.5),energy,Lz,-1.),depth,light);
  }
}
float forceU(float u){return u*(1.5*u-1.);}
void main(){
  vec3 d=normalize(ray.x*rightAxis+ray.y*vertical-ray.z*gaze);
  float mu=dot(d,radial);
  vec3 t=d-mu*radial;
  float sine=max(length(t),1.e-7);
  t/=sine;
  float u=1./radius;
  // Continuous boost into the rain frame. At full fall the common
  // sqrt(1-u) gamma factor cancels analytically, even across r=1.
  float v=fall*sqrt(u);
  float k=fall>=1.?1.:sqrt(max(0.,1.-u)/max(1.e-8,1.-v*v));
  float E=k*(1.+mu*v), L=radius*sine;
  float Lz=L*cross(radial,t).y;
  float w=-k*(mu+v)/L;
  vec4 light=vec4(0.,0.,0.,1.);
  vec3 escaped=vec3(0.);
  vec3 p=radial*radius;
  float phi=0.;
  // RK4 on u'' = 3u²/2 - u in the ray's orbital plane.
  for(int i=0;i<176;i++){
    if(light.a<.003 || (u>=1. && w>=0.) || E<=0.)break;
    float stepAngle=min(.095,max(.06,.08*u)/max(.001,abs(w)));
    if(u<.4)stepAngle=min(stepAngle,.105*max(.065,u)/max(.001,abs(w)));
    float a=forceU(u);
    float b=forceU(u+.5*stepAngle*w);
    float c=forceU(u+.5*stepAngle*(w+.5*stepAngle*a));
    float e=forceU(u+stepAngle*(w+.5*stepAngle*b));
    float nextU=u+stepAngle*(w+stepAngle*(a+b+c)/6.);
    w+=stepAngle*(a+2.*b+2.*c+e)/6.;
    if(nextU<=0.){
      phi+=stepAngle*u/(u-nextU);
      escaped=radial*cos(phi)+t*sin(phi);
      break;
    }
    phi+=stepAngle;
    vec3 q=(radial*cos(phi)+t*sin(phi))/nextU;
    if(min(u,nextU)<.35 && max(u,nextU)>.09)disk(p,q,stepAngle,E,Lz,light);
    p=q;
    u=nextU;
  }
  // Evaluate derivatives only after all lanes have left the ray loop.
  float footprint=max(length(dFdx(escaped)),length(dFdy(escaped)));
  if(dot(escaped,escaped)>.5)light.rgb+=light.a*sky(escaped,1./E,footprint);
  // Resolve the narrow high-order images at the analytic critical angle.
  float cosStatic=(1.5-radius)*sqrt(radius+3.)/pow(radius,1.5);
  // Rationalized aberration avoids 0/0 for a falling observer at r=1.
  float den=1.-v*cosStatic;
  float ringCos=(cosStatic-v)/max(den,.000001);
  if(fall>=1. && radius<1.5){
    float m=critical*critical/(radius*radius);
    ringCos=(1.-m)*(1.+v*cosStatic)/((cosStatic+v)*(1.+m*v*v));
  }
  float delta=abs(mu-ringCos)/max(.001,sqrt(max(0.,1.-ringCos*ringCos)));
  float width=max(.00038,pixel*.59);
  float ring=exp(-delta*delta/(width*width))+.10*exp(-delta/(width*6.));
  light.rgb+=light.a*vec3(1.,.67,.34)*ring*min(3.5,27./radius);
  vec3 rgb=light.rgb/(.49+light.rgb);
  gl_FragColor=vec4(pow(rgb,vec3(.65))*smoothstep(.055,.36,radius),opacity);
}

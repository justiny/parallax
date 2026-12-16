// Past-directed rays. Length unit = Schwarzschild radius, c = 1.
uniform sampler2D panorama, gas;
uniform float radius, clockTime, boost, fall, opacity, pixel;
uniform vec3 radial, rightAxis, vertical, gaze;
varying vec3 ray;
const float PI=3.141592654;
const float critical=2.598076211;

vec3 sky(vec3 d,float g){
  vec2 uv=vec2(atan(d.z,d.x)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5);
  vec3 s=textureLod(panorama,uv,0.).rgb;
  // A compact blue-white source on the initial optical axis resolves into
  // an Einstein ring at alignment, then separates into two images.
  float sep=length(d+normalize(vec3(0.,.065,1.)));
  float source=.54*exp(-sep*sep*100000.)+.021*exp(-sep*85.);
  vec3 stars=s*s*3.5+s*.26+vec3(.47,.74,1.)*source;
  return (stars+vec3(.001,.002,.006))*mix(vec3(1.),vec3(.37,.72,1.45),smoothstep(1.,3.,g))*min(g*g,18.);
}

// Integrate emission and absorption along the portion of a geodesic
// segment inside the flared gas layer. Lz is the past ray's angular momentum.
void disk(vec3 p, vec3 q,float energy,float Lz,inout vec4 light){
  float slab=.075*max(length(p),length(q));
  if(min(p.y,q.y)>slab || max(p.y,q.y)<-slab) return;
  float dy=q.y-p.y;
  vec2 edge=clamp((vec2(-slab,slab)-p.y)/(abs(dy)<1.e-7?1.e-7:dy),0.,1.);
  float start=min(edge.x,edge.y), span=abs(edge.y-edge.x);
  float dl=length(q-p)*span*.5;
  for(int j=0;j<2;j++){
    vec3 a=mix(p,q,start+span*(float(j)+.5)/2.);
    float r=length(a.xz);
    if(r<3. || r>16.)continue;
    float h=a.y/r;
    float omega=inversesqrt(2.*r*r*r);
    float az=atan(a.z,a.x)+clockTime*omega;
    vec2 flow=vec2(cos(az),sin(az));
    float x=log(r);
    vec2 cloud=textureLod(gas,flow*.43+vec2(x*1.8,h*3.+x*.9),0.).rg;
    float shear=textureLod(gas,flow*.51+vec2(x*3.+cloud.x*.23,x*1.4+h*2.2),0.).r;
    float z=(h+.016*(cloud.y-.5))/.017;
    float density=exp(-z*z)*smoothstep(0.,.12,r-3.)*(1.-smoothstep(6.,11.,r));
    density*=.07+2.7*pow(.6*cloud.x+.4*shear,2.);
    float alpha=1.-exp(-density*dl*4.5);
    // g = nu_observer/nu_emitter for circular Schwarzschild orbits.
    float g=sqrt(1.-1.5/r)/max(.001,energy+boost*omega*Lz);
    float heat=pow(3./r,.75)*(.65+.46*shear+.23*cloud.x);
    float temp=g*heat;
    vec3 color=mix(vec3(1.,.11,.016),vec3(1.,.46,.125),smoothstep(.12,.67,temp));
    color=mix(color,vec3(1.,.93,.78),smoothstep(.65,1.19,temp));
    color=mix(color,vec3(.58,.8,1.),smoothstep(1.22,2.1,temp));
    float power=pow(heat,3.)*pow(min(4.,g),4.)*(.18+1.95*shear);
    light.rgb+=light.a*alpha*color*power;
    light.a*=1.-alpha;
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
      light.rgb+=light.a*sky(radial*cos(phi)+t*sin(phi),1./E);
      break;
    }
    phi+=stepAngle;
    vec3 q=(radial*cos(phi)+t*sin(phi))/nextU;
    if(min(u,nextU)<.35 && max(u,nextU)>.09)disk(p,q,E,Lz,light);
    p=q;
    u=nextU;
  }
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
  float width=max(.00038,pixel*.55);
  float ring=exp(-delta*delta/(width*width))+.10*exp(-delta/(width*6.));
  light.rgb+=light.a*vec3(1.,.67,.34)*ring*min(2.,16./radius);
  vec3 rgb=1.-exp(-light.rgb*1.65);
  gl_FragColor=vec4(pow(rgb,vec3(.61))*smoothstep(.055,.36,radius),opacity);
}

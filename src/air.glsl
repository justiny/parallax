uniform vec3 eye;
uniform vec3 sun;
uniform sampler2D noiseMap;
uniform float time;
const float R=6371.;
const float PI=3.141592654;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float grain(){
  return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/210.;
}
vec2 clouds(vec2 p){
  vec2 a=texture2D(noiseMap,p).rg;
  vec2 b=texture2D(noiseMap,p*3.7+.07*a).rg;
  vec2 c=texture2D(noiseMap,p*14.7+.03*b).rg;
  return a*.61+b*.27+c*.12;
}
vec3 glow(vec3 dir){
  float d=distance(dir,sun);
  return vec3(1.,.405,.12)*(.31*exp(-d*7.)+.25*exp(-d*23.))+
    vec3(1.,.81,.46)*(.016/(.024+d)*exp(-d*7.)+1.66*(1.-smoothstep(.017,.019,d)));
}

// Single-scattering approximation with exponential Rayleigh and aerosol profiles.
// A spherical grazing ray has finite optical depth even at the horizon.
vec3 sky(vec3 dir, float height, float mu){
  float cosine=dot(dir,sun);
  float rayleigh=.75*(1.+cosine*cosine);
  float g=.81;
  float mie=(1.-g*g)/pow(1.+g*g-2.*g*cosine,1.5);
  float altitude=max(0.,height-2.6);
  float columnR=exp(-altitude/8.)/sqrt(.0018+sq(max(0.,mu)));
  float columnM=exp(-altitude/1.25)/sqrt(.00038+sq(max(0.,mu)));
  vec3 tau=vec3(.05,.125,.29)*columnR;
  vec3 scattered=(1.-exp(-tau))*rayleigh*vec3(.31,.56,.76);
  scattered+=vec3(1.,.69,.37)*.005*mie*(1.-exp(-columnM*.34));
  vec3 color=pow(scattered,vec3(.95))*vec3(.38,.89,.91);
  float forward=pow(max(cosine,0.),5.);
  float warmth=1.-smoothstep(.06,.30,mu);
  vec3 tint=mix(vec3(.89,.49,.36),vec3(1.01,.61,.29),forward);
  color=mix(color,tint,warmth*.99);
  color+=vec3(.235,.097,.098)*exp(-sq((mu-.223)/.106))*(.78+.22*forward);
  color+=vec3(.13,.075,.02)*exp(-mu*7.)*forward;
  color*=1.-.54*smoothstep(.28,.56,mu);
  // Sheared high-altitude ice clouds.
  if(mu>0. && height<11.){
    vec2 p=dir.xz/(mu+.025)*vec2(.072,.15)+vec2(time*.00023,.142);
    vec2 wisps=clouds(p+.055*texture2D(noiseMap,p*.7).rg);
    float thin=smoothstep(.48,.81,wisps.r*.83+wisps.g*.17)*smoothstep(.005,.14,mu);
    color=mix(color,vec3(1.,.73,.64)+.15*forward,thin*.31*(1.-smoothstep(4.,11.,height)));
  }
  return color+glow(dir);
}

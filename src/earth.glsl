varying vec3 ray;
uniform sampler2D dayMap,nightMap,earthData;
uniform float globeOpacity;
const vec3 north=vec3(-.6959,.7181,0.);
const vec3 prime=vec3(.7181,.6959,0.);

vec2 earthUV(vec3 n){
  return vec2(.5+.0188+atan(-n.z,dot(n,prime))/(2.*PI),.5+asin(clamp(dot(n,north),-1.,1.))/PI);
}

void main(){
  vec3 dir=normalize(ray);
  float r=length(eye);
  float h=r-R;
  float viewUp=dot(dir,eye/r);
  float nearDist=-r*viewUp;
  float impact=length(cross(eye,dir));
  float clearance=impact-R;
  bool hit=clearance<0. && nearDist>0.;
  float limb=-sqrt(max(0.,1.-sq(R/r)));
  float mu=viewUp-limb;
  vec3 color=vec3(0.);
  float alpha=1.;
  float aerialBlend=max(smoothstep(5.,10.,h),smoothstep(2.,9.,abs(eye.x)+abs(eye.z)));
  if(hit && aerialBlend==0.) {
    color=mix(vec3(.22,.24,.31),sky(dir,h,0.),smoothstep(-.15,.0,mu));
  } else if(!hit) {
    float closest=nearDist>0.?max(0.,clearance):h;
    float airDepth=exp(-closest/8.)/sqrt(.0018+sq(max(0.,viewUp)));
    vec3 base=sky(dir,h,max(0.,mu));
    vec3 n=normalize(eye+dir*max(0.,nearDist));
    float day=smoothstep(-.25,.25,dot(n,sun));
    // Tangent paths accumulate a bright, narrow airglow above the dark limb.
    float dens=exp(-closest/14.);
    vec3 rim=mix(vec3(.025,.12,.37),vec3(.12,.52,1.2),day);
    rim+=vec3(.57,.49,.38)*dens*day;
    float rimAlpha=1.-exp(-airDepth*.25-dens*1.7);
    float angleFade=smoothstep(.0,.42,mu);
    float blend=smoothstep(7.,85.,h);
    color=mix(base,rim+glow(dir)*.25,blend);
    alpha=mix(1.-smoothstep(4.,35.,h)*angleFade,rimAlpha,blend);
    float disc=1.-smoothstep(.011,.019,distance(dir,sun));
    alpha=max(alpha,disc*(1.-smoothstep(70.,150.,h)));
    color+=vec3(1.,.94,.77)*disc;
    if(alpha<.003) discard;
  } else {
    float travel=nearDist-sqrt(max(0.,(R-impact)*(R+impact)));
    vec3 n=normalize(eye+dir*travel);
    vec2 uv=earthUV(n);
    float light=dot(sun,n);
    float day=smoothstep(-.09,.28,light);
    float dusk=1.-smoothstep(-.12,.055,light);
    float edge=1.-sat(dot(-dir,n));
    vec3 albedo=texture2D(dayMap,uv).rgb;
    vec3 detail=texture2D(earthData,uv).rgb;
    vec3 lights=texture2D(nightMap,uv).rgb;
    float ocean=1.-detail.g;
    vec3 surface=mix(albedo*vec3(.88,1.,1.13),vec3(.025,.145,.26),ocean*.72);
    float spec=pow(max(0.,dot(reflect(-sun,n),-dir)),55.);
    surface+=spec*vec3(1.,.76,.44)*ocean*.56;
    vec2 w=uv*vec2(19.,9.5);
    vec2 flow=texture2D(noiseMap,w).rg;
    vec2 f=texture2D(noiseMap,w*4.57+flow*.35).rg;
    vec2 p=w*17.93+f*.37+flow*.94;
    vec2 a=texture2D(noiseMap,p).rg;
    vec2 b=texture2D(noiseMap,p*4.32+a*.35).rg;
    vec2 c=texture2D(noiseMap,p*17.14+b*.27+f).rg;
    vec2 m=texture2D(noiseMap,p*74.3+c*.35).rg;
    float localNoise=(a.r*.35+b.r*.31+c.r*.19+m.r*.15)+.4*(f.r-.5);
    float local=1.-smoothstep(60.,2100.,travel);
    float snow=smoothstep(.36,.76,localNoise+(m.g-.5)*.43);
    surface=mix(surface,mix(vec3(.041,.073,.132),vec3(.57,.65,.76),snow),local*(1.-ocean)*.75);
    float cover=detail.b*1.24+.23*(b.g-.5)+.35*(a.g-.5);
    float cloud=smoothstep(.08,.9,cover);
    cloud=mix(cloud,smoothstep(.40,.67,localNoise)*.91,.9*local);
    surface*=.76+localNoise*.34;
    surface=mix(surface,vec3(.94,.956,.99),cloud);
    float shade=.044+.98*pow(smoothstep(-.12,.71,light),.46);
    color=surface*shade+vec3(.006,.015,.032);
    color+=pow(lights,vec3(.83))*vec3(1.75,1.07,.56)*dusk*(1.-cloud*.45);
    color+=vec3(.044,.18,.36)*day*(.2+pow(edge,2.));
    color+=vec3(.065,.245,.57)*pow(edge,5.)*(.36+day);
    color+=vec3(.45,.135,.032)*exp(-sq(light/.11))*pow(edge,2.);
    if(h<150.){
      float farFog=1.-exp(-max(0.,travel-10.)*.012);
      float airmass=exp(min(0.,mu)*6.);
      vec3 aerial=mix(vec3(.18,.24,.37),vec3(.68,.65,.74),localNoise);
      aerial*=.5+.5*localNoise;
      aerial+=vec3(.74,.56,.42)*smoothstep(.5,.76,localNoise);
      vec3 horizon=sky(dir,h,0.)*vec3(.97,.93,.92);
      aerial=mix(aerial,horizon,farFog*airmass);
      color=mix(aerial,color,smoothstep(9.,100.,h));
      if(aerialBlend<1.){
        vec3 haze=mix(vec3(.22,.24,.31),sky(dir,h,0.),smoothstep(-.15,.0,mu));
        color=mix(haze,color,aerialBlend);
      }
    }
  }
  gl_FragColor=vec4(color+grain(),alpha*globeOpacity);
}

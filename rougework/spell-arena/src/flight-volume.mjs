// Front-to-back integration of the in-flight flame or dust. The sampled arc and
// opaque depth are shared with the mesh pass, including near-ground trajectories.
export const flightGLSL=`
uniform int flying;
uniform vec3 flightPath[6],flightDir,flightSide,flightUp,flightMin,flightMax;
uniform float flightTime,flightGain,flightSize,swirl,smoke,sootAmount,iceMist;
vec3 toFlight(vec3 d){return vec3(dot(d,flightSide),dot(d,flightUp),dot(d,flightDir));}
vec4 nearestWake(vec3 p){
 float best=1.e9,at=0.;vec3 delta=vec3(0.);
 for(int j=0;j<5;j++){
  vec3 a=flightPath[j],s=flightPath[j+1]-a;
  float u=clamp(dot(p-a,s)/max(.000001,dot(s,s)),0.,1.);
  vec3 d=p-a-u*s;float ds=dot(d,d);
  if(ds<best){best=ds;at=(float(j)+u)*.2;delta=d;}
 }
 return vec4(toFlight(delta),at);
}
vec3 airborne(vec3 bg,vec3 ro,vec3 rd,float opaqueDistance){
 if(flying<0)return bg;
 vec3 aa=(flightMin-ro)/rd,bb=(flightMax-ro)/rd;
 vec3 lower=min(aa,bb),upper=max(aa,bb);
 float nearT=max(0.,max(lower.x,max(lower.y,lower.z)));
 float farT=min(opaqueDistance,min(upper.x,min(upper.y,upper.z)));
 if(nearT>=farT)return bg;
 float stepSize=(farT-nearT)/62.;
 float jitter=.20+.60*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float through=1.,pressure=0.;vec3 light=vec3(0.);
 for(int i=0;i<62;i++){
  vec3 p=ro+rd*(nearT+(float(i)+jitter)*stepSize);
  if(p.y<.012)continue;
  vec3 q=toFlight(p-flightPath[0]);vec4 wake=nearestWake(p);
  q/=flightSize;wake.xyz/=flightSize;
  float tail=wake.w,rad=length(wake.xy),age=flightTime;
  vec3 anchor=vec3(wake.xy,q.z*.65+age*2.55);
  float n=noise3(anchor*.49+vec3(.53,.17,.31));
  float micro=noise3(anchor*1.18+vec3(.27*n,.22,-.33*n));
  float churn=(n-.5)*1.38+(micro-.5)*.54;
  float inWake=1.-smoothstep(-.04,.18,wake.z);
  float den;vec3 col;
  if(flying==0){
   vec3 hp=q;
   hp.xy+=.06*vec2(sin(3.7*q.z+age*6.),cos(4.3*q.z-age*4.));
   float body=1.-length(hp/vec3(.70,.65,.66));
   body=max(body,1.-length((hp-vec3(-.24,.14,-.20))/vec3(.47,.36,.46)));
   float angle=atan(wake.y,wake.x);
   float twist=angle*3.+tail*12.-age*5.+8.*(n-.5);
   float fingers=.5+.5*cos(twist);
   float width=(.22+.28*fingers)*(1.-.79*tail);
   float wick=(1.-rad/max(.025,width))*(1.-tail*.44);
   wick=mix(-1.,wick,smoothstep(.0,.22,tail+max(0.,-q.z))*inWake*(1.-smoothstep(.78,1.,tail)));
   float span=max(body,wick);
   vec3 fpos=vec3(wake.xy,q.z*.77+age*2.2);
   float high=noise3(fpos*1.48+vec3(micro*.51,n*.47,0.));
   float ridge=noise3(fpos*.56+vec3(.24*churn,.20*micro,.11*n));
   float swirl=sin(3.6*q.y+5.4*q.z+14.*ridge+2.5*sin(q.x*4.-age*2.+3.*micro));
   float folds=.5+.5*swirl;
   float hotEdge=exp(-4.1*abs(swirl))*(.58+.42*high);
   float warp=churn*.70+.31*(high-.5)+.14*(folds-.5);
   float flame=span+warp;
   float billow=smoothstep(-.065,.19,flame);
   float soot=smoothstep(-.29,.10,span+.62*churn)*(1.-smoothstep(.03,.41,flame));
   den=billow*(4.55+.88*folds)+soot*.97*sootAmount;
   float temp=clamp(.11+.39*span+.70*churn+.31*folds+.39*hotEdge+.22*(high-.5)-.23*tail,0.,1.);
   col=mix(vec3(.032,.014,.009),vec3(.42,.039,.003),smoothstep(.09,.34,temp));
   col=mix(col,vec3(2.6,.25,.009),smoothstep(.30,.57,temp));
   col=mix(col,vec3(4.4,1.05,.056),smoothstep(.55,.79,temp));
   col=mix(col,vec3(5.8,2.28,.30),smoothstep(.77,.98,temp));
   col*=mix(.64,1.13,high);
   pressure+=stepSize*soot*.6;
  }else if(flying==1){
   float aft=tail*(1.-tail);
   float curl=sin(11.*tail+age*9.+churn*3.);
   float band=exp(-pow((rad-.08-.14*tail-.055*curl)/.14,2.));
   float collar=exp(-pow((length(q.xy)-.25)/.075,2.)-pow((q.z+.79)/.10,2.));
   den=iceMist*(band*aft*2.9*inWake+.9*collar)*smoothstep(.25,.71,n+.10*curl);
   col=mix(vec3(.25,.49,.69),vec3(.91,1.31,1.7),smoothstep(.31,.75,n));
  }else if(flying==4){
   float a=atan(q.y,q.x),r=length(q.xy);
   float phase=a*2.0+q.z*4.2-age*5.5*swirl+churn*2.3;
   float ring=exp(-pow((r-(.43+.09*sin(phase)))/(.16+.07*n),2.)-pow((q.z+.13)/.76,2.));
   float tear=smoothstep(-.62,.68,sin(phase)+churn*1.4);
   float smokeTrail=exp(-rad*rad*6.)*(1.-tail)*inWake*smoothstep(.34,.74,n+micro*.22);
   den=smoke*(3.8*ring*(.18+.82*tear)+2.3*smokeTrail);
   col=mix(vec3(.009,.006,.017),vec3(.19,.079,.26),.60*smoothstep(.49,.82,micro)+.23*tear);
  }else{
   // Dust makes an incomplete rolling front visible. The open eye transmits the slab.
   age*=swirl; q.xy=mat2(.92,-.39,.39,.92)*q.xy;q.yz=mat2(.82,-.57,.57,.82)*q.yz;float angle=atan(q.y,q.x),roll=.5+.5*sin(2.*angle-age*7.+q.z*3.);
   float radius=.72+.14*sin(2.*angle-age*3.4)+.07*sin(5.*angle+.7*age);
   float tube=length(vec2(length(q.xy)-radius,q.z*.80-.07*sin(angle*3.+age*4.)));
   float wall=exp(-pow((tube+.13*churn)/max(.058,.097+.095*roll),2.));
   float dust=smoothstep(.25,.73,.50*n+.50*micro+.12*roll);
   float broken=.08+.92*smoothstep(-.40,.61,cos(angle*1.47+age*2.7)+.32*sin(angle*4.-q.z));
   float whorl=wall*broken*(.31+1.86*dust);
   float wa=atan(wake.y,wake.x);
   float lane=exp(-pow((rad-(.19+.38*(1.-tail)+.09*churn))/.18,2.));
   float streak=inWake*lane*pow(.5+.5*cos(wa*2.-tail*10.+age*4.+churn*5.),3.)*(1.-tail);
   float yard=length(p.xz-flightPath[0].xz);
   float ground=exp(-pow((yard-.58)/.70,2.)-p.y*5.)*smoothstep(.33,.63,n)*exp(-max(0.,flightPath[0].y-1.)*2.);
   den=(whorl*3.7+streak*1.15+1.20*ground)*(.77+.29*sin(11.*angle+.7*age+churn*7.));
   float sun=clamp(.27+.80*dust+.30*q.y,0.,1.);
   col=mix(vec3(.055,.043,.036),vec3(.53,.42,.30),sun);
   col+=vec3(.14,.15,.17)*wall*pow(dust,2.);
   pressure+=stepSize*wall*broken;
  }
  float opa=1.-exp(-max(den,0.)*stepSize*flightGain);
  light+=through*opa*col;through*=1.-opa;if(through<.014)break;
 }
 if(pressure>.002){
  vec2 bend=vec2(sin(U.y*97.+flightTime*9.),cos(U.x*103.-flightTime*6.));
  bg=mix(bg,texture2D(base,U+bend*min(.0028,pressure*.0027)).rgb,min(1.,pressure*2.));
 }
 return light+bg*through;
}`;


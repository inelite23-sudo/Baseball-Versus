// What bodies are covered in: skin, fur and scales, and every outfit. All painted by the graphics card, so a new look costs no extra shapes.
// R is the place on the resting body in metres, RN the direction the surface faces there.
export const FIT = { jersey: 0, suit: 1, tux: 2, shirtless: 3, trunks: 4, tank: 5, aloha: 6, denim: 7, hero: 8, gi: 9, space: 10, knight: 11, bones: 12, pajamas: 13, fur: 14 };
export const MARK = { plain: 0, spots: 1, stripes: 2, leopard: 3, socks: 4, split: 5, bones: 6 };
export const NOISE = `float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bump(vec3 n,float h,vec3 vp){vec3 dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g);}`;
// ON: 0 body, 1 head, 2 hands and feet, 3 tail. It says how to read R.
export const FLESH = `float boneY(vec3 R,vec3 RN){float x=abs(R.x),w=9.;
 vec2 ar=vec2(x-.19,R.y-1.475);float t=dot(ar,vec2(.7071,-.7071)),l=abs(dot(ar,vec2(.7071,.7071)));
 if(t>.05&&x>.2){float e=min(min(abs(t-.03),abs(t-.285)),abs(t-.54));w=l-.011-.016*smoothstep(.05,.0,e);if(t>.31&&t<.52)w=abs(l-.011)-.006;}
 else if(R.y<.9){float e=min(min(abs(R.y-.9),abs(R.y-.49)),abs(R.y-.1));w=abs(x-.103)-.013-.018*smoothstep(.06,.0,e);if(R.y<.43&&R.y>.14)w=abs(abs(x-.103)-.012)-.007;}
 else{float s=abs(R.y-1.27);w=x-.011-.004*step(.5,fract(R.y*26.));if(RN.z>0.&&R.y<1.14)w=9.;
  if(R.y>1.13&&R.y<1.46){float g=abs(fract((R.y+x*x*(RN.z>0.?-1.6:1.6))*19.)-.5)/19.;w=min(w,max(g-.0085,x-.125-.02*smoothstep(1.15,1.3,R.y)));}
  w=min(w,max(abs(R.y-1.468-.12*x)-.009,x-.17));if(R.y<1.05)w=min(w,abs(length(vec2(x-.066,(R.y-.965)*.9))-.044)-.012);}
 return smoothstep(.003,-.002,w);}
void flesh(vec3 R,vec3 RN,inout vec3 col,inout float rough,inout float metal,inout vec3 glo,inout float ht){
 if(kind==0){float q=nn(R*38.);col=skin*vec3(1.05,.975,.94)*(.95+.08*q);rough=.55;}
 else if(kind==1){float s=min(abs(fract(R.y*9.)-.5),abs(fract((abs(R.x)-R.y)*6.)-.5));float ln=smoothstep(.035,.015,s);col=mix(vec3(.25,.28,.33),vec3(.04),ln);rough=.3;metal=.85;glo+=glow*ln*.5;}
 else if(kind==2){float f=nn(floor(R*34.)+3.);col=skin*(.55+.7*f);rough=.1;glo+=skin*(.1+.3*f*f);}
 else if(kind==3){float f=nn(R*26.+vec3(0.,-tm*.6,0.));col=vec3(.018,.012,.04);rough=.35;glo+=glow*(.03+.55*smoothstep(.66,.86,f));}
 else{float x=abs(R.x),m=0.,z=ON==1?1.9:1.;col=skin;vec3 pale=mix(skin,vec3(1.,.97,.9),.62);
  float belly=0.;if(ON==0&&pal>.5&&mark!=6)belly=smoothstep(.112,.085,length(vec2(x,(R.y-1.2)*.4)))*smoothstep(.1,.45,RN.z);if(mark==5)belly=0.;
  if(mark==1)m=smoothstep(.60,.64,nn(R*13.*z+7.));
  else if(mark==2){float s=sin((ON==0&&x>.2?(x-R.y)*34.:ON==3?R.z*46.:ON==1?(R.y+R.z*.4)*88.:R.y*44.)+nn(R*11.*z)*4.);m=smoothstep(.35,.6,s)*(ON==1?max(smoothstep(.02,.05,R.y),smoothstep(.05,.02,R.z)):1.);}
  else if(mark==3){float n=nn(R*19.*z+3.);m=smoothstep(.56,.6,n)*smoothstep(.76,.72,n);}
  else if(mark==4){m=ON==2?1.:ON==3?(pal<.5?0.:smoothstep(-.4,-.44,R.z)):ON==0?max(smoothstep(.215,.235,x)*step(.95,R.y),smoothstep(.5,.46,R.y)):smoothstep(.115,.12,R.y+x*.25);if(ON==0&&pal<.5)m=max(m,smoothstep(1.33,1.35,R.y)*step(R.y,1.53));if(ON==3&&m>.0)m=-m;}
  else if(mark==5)m=ON==1?smoothstep(-.09,-.095,R.y):1.;
  col=mix(col,m<0.?pale:two,abs(m)*(1.-belly));col=mix(col,pale,belly);
  if(tex==0){float q=nn(R*vec3(130.,52.,130.));col*=.84+.24*q;ht+=q*.0011;rough=.92;}
  else if(tex==1){vec2 g=vec2(atan(R.x,R.z+.001)*(ON==1?7.:4.5),R.y*(ON==1?74.:56.));if(ON!=1&&x>.2)g=vec2(R.z*62.,(x-R.y)*46.);if(ON==3)g=vec2(R.x*56.,R.z*50.);g.x+=.5*mod(floor(g.y),2.);vec2 c=abs(fract(g)-.5);float e=max(c.x*.8+c.y*.55,c.y);col*=1.05-.17*smoothstep(.34,.5,e);ht-=.0011*smoothstep(.3,.5,e);rough=.55;}
  else{col*=.94+.1*nn(R*30.);rough=.38;}
  if(mark==6&&ON==0){float b=boneY(R,RN);col=mix(two*.7,skin,b);ht=b*.002;rough=.7;}if(mark==6&&ON==1)rough=.6;col=min(col,vec3(.6));}
}`;
const FOLDS = 'float fold=nn(vec3(R.x*9.+R.y*6.,R.y*12.-R.x*5.,R.z*10.));';
const JERSEY = `
  col=shirt;float cuff=smoothstep(.186,.189,t)*step(.09,t);if(arm)col=mix(col,trim,cuff);
  float yoke=smoothstep(.004,.0025,abs(abs(R.x)-.012-.0))*step(0.,RN.z);if(!arm){col=mix(col,trim,yoke*step(R.y,1.55));
   if(RN.z>0.&&x<.0075){float b=fract((R.y-1.)*11.);col=mix(col,trim*1.05,smoothstep(.09,.06,abs(b-.5)));ht+=.0006*smoothstep(.09,.05,abs(b-.5));}
   float pipe=smoothstep(.007,.004,abs(RN.x*sign(R.x)-.86)*.22)*step(R.y,1.36);col=mix(col,trim,pipe);DECO(1.,1.)}
  ${FOLDS}float am=.003+.009*smoothstep(1.2,1.0,R.y)+.004*smoothstep(.12,.0,abs(t));ht+=fold*am;col*=.9+.14*fold;rough=.82;`;
const PANTS = `if(R.y>.945){col=vec3(.035,.025,.022);rough=.35;if(RN.z>.6&&x<.024){col=vec3(.75,.7,.6);metal=.9;rough=.25;}float lp=smoothstep(.007,.005,abs(x-.08));col=mix(col,pant*.8,lp);ht=.004*lp;glo+=glow*.9*smoothstep(.0022,.0012,abs(R.y-.947));}
 else if(R.y>.325){col=pant;col=mix(col,shirt,smoothstep(.0,.03,side-.35));float fold=nn(vec3(R.x*9.,R.y*13.+R.x*6.,R.z*10.));float am=.0025+.006*smoothstep(.14,.0,abs(R.y-.48))+.006*smoothstep(.12,.0,abs(R.y-.88))+.005*smoothstep(.1,.0,abs(R.y-.35));ht=fold*am;col*=.68+.12*fold;rough=.84;
  float dirt=smoothstep(.45,.75,nn(R*16.)*.6+.4*smoothstep(.12,.0,abs(R.y-.49)))*step(0.,RN.z);col=mix(col,vec3(.36,.22,.13),dirt*.35);}
 else{float s=smoothstep(.0095,.0065,abs(R.y-.2075))+smoothstep(.0095,.0065,abs(R.y-.2375));col=mix(shirt*.8,trim,s);rough=.92;}`;
const FLORAL = `{vec2 g=vec2(R.x+(RN.z<0.?.31:0.)+R.z*.35,R.y)*11.;g.x+=.5*mod(floor(g.y),2.);vec2 id=floor(g),c=fract(g)-.5+.16*vec2(hh(vec3(id,1.))-.5,hh(vec3(id,2.))-.5);float a=atan(c.y,c.x)+hh(vec3(id,4.))*6.,r=length(c),pt=.27+.09*cos(a*5.);
  col=mix(col,vec3(.12,.42,.2),smoothstep(.02,-.02,abs(c.x+c.y)-.05)*step(r,.47));col=mix(col,trim,smoothstep(pt+.02,pt-.02,r));col=mix(col,vec3(.98,.74,.16),smoothstep(.085,.06,r));}`;
const GEAR = `if(gear>.5&&RN.z>.1&&R.y>=.985&&R.y<1.5&&x<.17){float g=abs(fract((R.y+R.x*R.x*2.)*13.)-.5);col=trim*.42*(.55+smoothstep(.06,.2,g)*.6);ht=.012*smoothstep(.0,.3,g);rough=.45;metal=0.;glo=vec3(0);}
 if(gear>.5&&RN.z>.0&&R.y<.325){col=trim*.42;rough=.4;metal=0.;ht=.008*smoothstep(.0,.3,abs(fract(R.y*14.)-.5));}`;
const HAIDE = 'flesh(R,RN,col,rough,metal,glo,ht);';
const CHEST = `if(kind==0&&!arm&&R.y>.985&&RN.z>0.){float l=smoothstep(.006,.0,x)*smoothstep(1.5,1.4,R.y),p=smoothstep(.010,.0,abs(R.y-1.318-.35*max(0.,.06-x)*0.-x*x*2.))*step(x,.13)*step(.012,x),a=smoothstep(.008,.0,min(abs(R.y-1.245),min(abs(R.y-1.19),abs(R.y-1.135))))*step(x,.062)+smoothstep(.007,.0,abs(x-.066))*step(R.y,1.28)*step(1.06,R.y);float d=clamp(l*.7+p+a*.6,0.,1.);col*=1.-.2*d;ht-=.003*d;col=mix(col,col*vec3(.72,.5,.46),smoothstep(.0125,.009,length(vec2(x-.088,R.y-1.345))));col*=1.-.55*smoothstep(.008,.004,length(vec2(R.x,(R.y-1.075)*.7)));}
  if(kind==0&&!arm&&RN.z<0.&&R.y>1.){float l=smoothstep(.012,.0,x);col*=1.-.14*l;ht-=.004*l;}`;
// each outfit: paint for wherever the body is covered; expects x, t, arm, side, neck, cl in scope
const WEAR = {
  0: `if(neck){if(cl<0.){col=trim*.8;rough=.85;ht=.0016*smoothstep(-.02,-.008,cl);}else{${HAIDE}col*=.82+.18*smoothstep(.0,.02,cl);}}
 else if(arm&&t>.218){${HAIDE}if(band>0.&&t>.47&&t<.51){col=trim;rough=.85;}}else if(R.y>=.985){${JERSEY}}else ${PANTS}`,
  5: `float hole=x-.128-.035*smoothstep(1.44,1.3,R.y);bool open=arm||(hole>0.&&R.y>1.3);if(neck&&cl>-.012||open&&R.y>.985){${HAIDE}}else if(R.y>=.985){${JERSEY}if(R.y>1.3)col=mix(col,trim,smoothstep(-.012,-.009,hole));if(neck)col=trim;}else ${PANTS}`,
  3: `if(neck||R.y>=.985){${HAIDE}${CHEST}}else ${PANTS}`,
  4: `if(R.y>.985||R.y<.6||neck){${HAIDE}${CHEST}}else{col=shirt;rough=.8;${FLORAL}float w=smoothstep(.957,.96,R.y);col=mix(col,trim,w);if(RN.z>0.&&R.y<.965&&R.y>.9)col=mix(col,vec3(.95),smoothstep(.004,.002,abs(x-.012-(.96-R.y)*.25)));${FOLDS}ht+=fold*.007;col*=.86+.2*fold;}`,
  1: null, 2: null,
  6: `float vee=(R.y-1.4)*.62;bool chest=RN.z>0.&&x<vee&&!arm;if(neck&&cl>0.||chest||arm&&t>.218||R.y<.6){${HAIDE}}
 else if(R.y>.862){col=shirt;rough=.8;${FLORAL}if(RN.z>0.&&!arm){float e=smoothstep(.022,.018,x-vee)*step(0.,vee);col=mix(col,trim,e);ht+=.002*e;if(x<.006&&fract(R.y*10.)<.12)col=vec3(.95);if(x<.0016)col*=.5;}${FOLDS}ht+=fold*.008;col*=.88+.18*fold;}
 else{col=pant*.92;${FOLDS}ht+=fold*.007;col*=.8+.2*fold;rough=.88;}`,
  7: `vec3 dn=vec3(.075,.15,.32);bool fr=RN.z>0.;bool bib=!arm&&(R.y<1.06||fr&&x<.112&&R.y<1.35||abs(x-.085)<.021&&R.y>1.1||!fr&&x<.09&&R.y<1.2);
 if(neck&&cl>0.||arm&&t>.218){${HAIDE}}
 else if(bib||R.y<.985){float w=hh(floor(vec3(R.x*300.,R.y*300.,1.)));col=dn*(.85+.3*w);float st=0.;if(fr&&R.y>1.06)st=max(smoothstep(.003,.001,abs(x-.104))*step(R.y,1.345),smoothstep(.003,.001,abs(R.y-1.342))*step(x,.106));st=max(st,smoothstep(.003,.001,abs(R.y-1.055)));if(fr&&!arm&&x<.062&&R.y>1.17&&R.y<1.275)st=max(st,smoothstep(.003,.001,min(.06-x,min(R.y-1.172,1.273-R.y))));if(R.y<.16)col*=1.35;st=max(st,smoothstep(.02,.012,abs(side-.2))*step(R.y,.95)*.6);col=mix(col,vec3(.78,.5,.2),st);if(fr&&length(vec2(x-.085,R.y-1.325))<.0135){col=vec3(.85,.62,.2);metal=.9;rough=.3;ht=.003;}${FOLDS}ht+=fold*.006;col*=.85+.2*fold;rough=.92;}
 else{vec2 g=abs(fract(vec2((arm?t:R.x)*13.,R.y*13.+(arm?x*6.:0.)))-.5);col=mix(shirt,trim,.45*step(.3,g.x)+.45*step(.3,g.y));col*=1.-.4*step(.46,max(g.x,g.y));${FOLDS}ht+=fold*.006;col*=.88+.16*fold;rough=.9;}`,
  8: `col=shirt;rough=.42;float hem=.0;if(neck&&cl>.0){${HAIDE}}else{if(arm&&t>.4||R.y<.36&&x<.2)col=trim;if(R.y<.965&&!arm)col=shirt*.92;if(R.y<.95&&R.y>.83+x*.35&&!arm)col=trim;if(R.y<.36&&!arm)col=trim*.92;
  float em=x/.095+abs(R.y-1.365)/.075;if(RN.z>0.&&!arm){if(em<1.)col=trim;if(em<.8){col=shirt*.75;vec2 q=vec2(R.x,R.y-1.368);float bo=step(abs(q.x+q.y*.45),.0125*(1.-abs(q.y)/.075))+step(abs(q.y-q.x*.2),.007)*step(abs(q.x),.028);col=mix(col,trim,min(bo,1.));glo+=glow*min(bo,1.)*.8;}ht+=.002*smoothstep(1.02,.96,em);}
  if(!arm&&abs(R.y-.972)<.02){col=vec3(.86,.62,.18);metal=.8;rough=.3;if(RN.z>.4&&length(vec2(x,R.y-.972))<.026)glo+=glow*.6;}
  if(!arm&&RN.z>0.&&R.y>.99&&em>1.05){float d=smoothstep(.008,.0,min(abs(R.y-1.245),min(abs(R.y-1.19),abs(R.y-1.135))))*step(x,.062)+smoothstep(.006,.0,x)*step(R.y,1.3);ht-=.003*min(d,1.);col*=1.-.14*min(d,1.);}}`,
  9: `float vee=(R.y-1.13)*.26;bool op=RN.z>0.&&!arm&&R.y>1.13&&x<vee;if(neck&&cl>-.01||op||arm&&t>.47||R.y<.17){${HAIDE}${CHEST}}
 else{col=shirt;rough=.9;if(RN.z>0.&&!arm&&R.y>.862){float e=x-max(vee,.0);if(R.y>1.13&&e<.03){col=mix(shirt,trim,.85);ht+=.003;}if(R.y<1.13&&abs(R.x-(1.13-R.y)*.3-.0)<.012)col=trim;}if(abs(R.y-1.0)<.024&&!arm){col=trim*.9;ht=.006;}if(RN.z>0.&&!arm&&R.y<1.&&R.y>.87&&abs(abs(R.x-.004)-.018-(1.-R.y)*.22)<.0135){col=trim*.95;ht=.006;}if(length(vec2(R.x,R.y-1.))<.026&&RN.z>0.)col=trim*.75;
  if(R.y<.862)col=shirt*.94;${FOLDS}ht+=fold*.011;col*=.84+.22*fold;}`,
  10: `col=vec3(.72,.735,.78);rough=.68;if(neck&&cl>.035){${HAIDE}}else if(neck){col=vec3(.4,.42,.47);metal=.2;rough=.5;ht=.004;}
 else{float rg=arm?t*26.:R.y*22.;bool soft=arm?(t>.2&&t<.4):(R.y<.62&&R.y>.36);if(soft){float g=abs(fract(rg)-.5);ht=.012*g;col*=.72+.5*g;}if(arm&&(abs(t-.13)<.018||abs(t-.51)<.016)||!arm&&(abs(R.y-.74)<.02||abs(R.y-.17)<.018))col=shirt;if(!arm&&R.y<.9&&side>.55)col=trim*.95;if(abs(R.y-.985)<.02&&!arm){col=vec3(.2,.21,.25);rough=.4;}
  if(!arm&&RN.z>0.&&x<.1&&R.y>1.12&&R.y<1.25){col=vec3(.3,.32,.38);ht=.01;vec2 b=vec2((R.x+.1)*25.,(R.y-1.12)*23.);vec2 c=fract(b)-.5;if(length(c)<.26&&b.y<2.9&&b.y>.1){float h=hh(vec3(floor(b),3.));col=h<.33?shirt:h<.66?trim:glow;glo+=col*.35;}}else if(!arm){DECO(1.,1.)}${FOLDS}ht+=fold*.006;col*=.9+.12*fold;}`,
  11: `col=mix(vec3(.36,.38,.43),shirt,.14);metal=.7;rough=.5;float pl;if(neck&&cl>.03){metal=0.;${HAIDE}}else{bool jt=arm?(abs(t-.29)<.045||t>.515):(abs(R.y-.49)<.04||abs(R.y-.905)<.045||neck);
  if(jt){vec2 g=fract(vec2((R.x+R.z)*95.,R.y*95.+.5*mod(floor((R.x+R.z)*95.),2.)))-.5;float r=abs(length(g)-.32);col=vec3(.4,.42,.46)*(1.-.75*smoothstep(.08,.16,r));ht=-.001*r;rough=.45;}
  else{pl=arm?abs(fract(t*7.5)-.5):abs(fract(R.y*(R.y<.9?5.2:8.5)+(RN.z>0.?x*.9:0.))-.5);float e=smoothstep(.45,.485,pl);col*=1.-.6*e;ht-=.004*e;if(!arm&&R.y>1.2&&R.y<1.5&&RN.z>0.){float v=abs(x-(R.y-1.2)*.5)-.004;col=mix(col,vec3(.85,.62,.2),smoothstep(.002,.0,v));float em=x/.05+abs(R.y-1.4)/.06;if(em<1.){col=shirt;metal=.3;}}if(!arm&&R.y>.9&&R.y<.985)col=vec3(.2,.13,.08),metal=0.,rough=.6;if(arm&&t<.09)ht+=.004;col=mix(col,vec3(.8,.58,.2),smoothstep(.405,.42,pl)*(1.-e)*.8);if(!arm&&RN.z>0.&&R.y<.86&&R.y>.6&&x<.085&&x>.0)col=mix(col,trim*.8,.0);}
  col*=.8+.35*nn(R*14.);}`,
  12: `if(neck&&cl>.0){${HAIDE}}else{float b=boneY(R,RN);col=mix(vec3(.018,.017,.024),vec3(.78,.76,.68),b);glo+=glow*b*.05;ht=b*.0015;rough=.8;}`,
  13: `if(neck&&cl>0.){${HAIDE}}else{float s=arm?t*16.:(R.x+(abs(RN.x)>.7?R.z*sign(R.x):0.))*24.;col=mix(shirt,trim,smoothstep(.36,.4,abs(fract(s)-.5)));bool fr=RN.z>0.&&!arm;if(fr&&R.y>.862){if(x<.012)col=shirt*.92;if(x<.0075&&abs(fract(R.y*9.)-.5)<.06)col=vec3(.95);float e=x-(R.y-1.42)*.5;if(R.y>1.42&&e<.028)col=trim;}if(arm&&t>.5||R.y<.11||abs(R.y-.872)<.009&&!arm)col=trim*.95;if(fr&&R.x>.055&&R.x<.12&&R.y>1.3&&R.y<1.385){col=mix(col,shirt*.85,step(1.37,R.y));}${FOLDS}ht+=fold*.011;col*=.84+.22*fold;rough=.92;}`,
  14: `${HAIDE}if(neck||R.y>1.5){float c=abs(R.y-1.548+.42*max(R.z,0.)*1.-.0);if(neck&&c<.0135){col=shirt;rough=.5;ht=.004;}}`,
};
const suit = (tux) => `float vee=(R.y-1.1)*.17;bool fr=RN.z>0.&&!arm;bool in_=fr&&R.y>1.1&&x<vee;vec3 cl1=shirt*.82;rough=.86;
 if(neck&&cl>0.){${HAIDE}}else if(neck){col=vec3(.76);ht=.002;if(fr&&x<.02&&R.z>.0)col=${tux ? 'vec3(.02)' : 'trim*.85'};}
 else if(arm&&t>.512){col=vec3(.76);}
 else if(in_){col=vec3(.76);${tux ? `float bw=.006+x*.42;if(abs(R.y-1.505)<min(bw,.02)&&x<.05){col=vec3(.015);rough=.3;ht=.004;}else if(x<.0045&&abs(fract(R.y*15.)-.5)<.07)col=vec3(.03);else ht+=.0012*step(.5,fract(x*90.));` : `float w=.013+.0165*smoothstep(1.49,1.18,R.y);if(R.y>1.487)w=.0175;if(x<w){float s=step(.5,fract((R.x+R.y)*22.));col=mix(trim,trim*.62,s);ht+=.004;rough=.5;if(abs(R.y-1.485)<.0016)col*=.4;}`}}
 else if(R.y>.862){col=cl1;if(fr&&R.y>1.1){float lw=vee+.012+.034*smoothstep(1.1,1.32,R.y)*smoothstep(1.56,1.42,R.y);if(x<lw){col=cl1*${tux ? '.35;rough=.28' : '.78'};ht+=.0035;}if(abs(R.y-1.37)<.006&&x<lw&&x>lw-.026)col*=.4;}
  if(fr&&R.y<1.1&&abs(R.x)<.0016)col*=.35;if(fr&&(length(vec2(R.x-.014,R.y-1.085))<.0085||length(vec2(R.x-.014,R.y-1.0))<.0085)){col=vec3(.03);rough=.25;ht+=.002;}
  if(fr&&R.x>.082&&R.x<.128&&R.y>1.352&&R.y<1.375+.012*abs(fract(R.x*44.)-.5)){col=${tux ? 'vec3(.93)' : 'trim'};}if(fr&&abs(R.y-.955)<.0035&&abs(x-.115)<.04)col*=.45;if(!fr&&!arm&&x<.0016&&R.y<1.3)col*=.5;if(arm&&t>.46&&abs(fract(t*55.)-.5)<.18&&RN.z<-.3&&t<.51)col=vec3(.03);${FOLDS}ht+=fold*.0055;col*=.9+.14*fold;}
 else{col=cl1*.92;${tux ? 'if(abs(side-.9)<.1){col=vec3(.015);rough=.3;}' : 'float cr=smoothstep(.0035,.001,abs(x-.105))*step(.3,RN.z);col*=1.-.2*cr;ht+=.002*cr;'}${FOLDS}ht+=fold*.005;col*=.88+.14*fold;}`;
WEAR[1] = suit(false); WEAR[2] = suit(true);
// name and number: DECO(front, back)
const deco = (s) => s.replace(/DECO\(([\d.]+),([\d.]+)\)/g, (_, f, b) => `vec2 uv=vec2(.5+(RN.z<0.?-1.:1.)*flip*R.x/.34,(R.y-1.13)/.36);if(uv.y>0.&&uv.y<1.&&uv.x>0.&&uv.x<1.&&abs(RN.z)>.15){vec4 d=texture2D(deco,vec2(uv.x*.5+(RN.z<0.?0.:.5),uv.y));d.a*=RN.z<0.?${b}:${f};col=mix(col,d.rgb,d.a);ht+=d.a*.0006;}`);
export const bodyPaint = (fit) => deco(`float x=abs(R.x);vec2 ar=vec2(x-.19,R.y-1.475);float t=dot(ar,vec2(.7071,-.7071)),pp=length(vec3(ar-t*vec2(.7071,-.7071),R.z+.01));bool arm=t>.09&&pp<.12&&R.y>.98&&x>.2;
 float side=smoothstep(.93,.97,RN.x*sign(R.x));bool neck=R.y>1.52&&length(vec2(R.x,R.z+.02))<.1;float cl=R.y-1.556+.45*max(R.z+.02,0.);
 ${WEAR[fit]}\n${GEAR}`);

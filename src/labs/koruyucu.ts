/** Koruyucular, oyundaki ışıkla. lab.html?lab=koruyucu&kind=last-guardian-storm|last-guardian-crown|frost-stag|root-mother|cliff-crane
 *  clip=sergi|dovus|calm|<hamle>, aci=on|capraz|yan|arka|goz|bas, hour=0..24 */
import * as T from 'three';
import type { Combatant,Damage,Lab } from '../contracts';
import { LastGuardian,CROWN,STORM } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import { FrostStag } from '../creatures/frost-stag';
import { CliffCrane } from '../creatures/cliff-crane';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { Painter,REGION_IDS,paintMaterial,paintUniforms } from '../render';

type Vec=[number,number,number];
type Shot=readonly [from:Vec,to:Vec,fov:number];
interface Stage { shots:Record<string,Shot>; fight:Shot; calm?:Shot; ground:string; grass:string; hour:number; sun:Vec }
const DRAGON:Stage={
  shots:{capraz:[[-20,10,-52],[-1,9.2,2],24],on:[[0,9,-58],[0,9,0],22],yan:[[-62,9,3],[0,9,3],24],arka:[[34,16,48],[0,8,2],26],goz:[[-5,1.7,-19],[0,9.4,0],70],bas:[[-9,14,-25],[-1.6,14.6,-6],24]},
  calm:[[-17,9,-36],[-1.5,4.2,1.5],31],fight:[[-28,17,-52],[0,9,-3],36],ground:'#5a4a50',grass:'#7a6260',hour:17.2,sun:[-.52,.62,-.58],
};
const STAG:Stage={
  shots:{capraz:[[17,6.5,-23],[-.6,7.4,1.4],37],on:[[0,6.5,-32],[0,7.4,0],31],yan:[[34,6.6,2],[0,7.2,3],34],arka:[[-18,9,24],[0,6,1],30],goz:[[4,1.7,-15],[0,6.6,-1],56],bas:[[7,10.4,-12],[0,10.3,-2.6],26]},
  calm:[[15,6,-20],[0,4.6,.6],40],fight:[[26,13,-33],[0,6,-7],43],ground:'#7f9cc4',grass:'#a9c0de',hour:18.2,sun:[.55,.6,-.58],
};
const TREE:Stage={
  shots:{capraz:[[13,7.4,-33],[0,7.3,0],30],on:[[0,7.2,-36],[0,7.3,0],28],yan:[[37,7,0],[0,7.3,0],29],arka:[[-20,10,30],[0,6,0],28],goz:[[4,1.7,-17],[0,6.8,0],56],bas:[[4.2,11.3,-13],[0,11.3,-1.4],26]},
  fight:[[17,16,-34],[0,5.4,-4],46],ground:'#6b5640',grass:'#6f7a42',hour:16.6,sun:[.5,.66,-.56],
};
const CRANE:Stage={shots:{capraz:[[6,7.61,-36],[0,6.41,0],25]},fight:[[10,22,-33],[0,12,-4],41],ground:'#8a8f86',grass:'#8b9a62',hour:16,sun:[.5,.6,-.6]};
/** Sergide arkadaki kâğıdın uzaklığı ve boyu (m). */
const PAPER_AT=150,FIELD=900,EXHIBIT_HOUR=15.2;

function paper(range:(a:number,b:number)=>number){
  const c=document.createElement('canvas');
  c.width=1536;c.height=864;
  const g=c.getContext('2d')!,wash=g.createRadialGradient(768,400,60,768,432,1000);
  wash.addColorStop(0,'#f0cfa6');wash.addColorStop(.7,'#e3b98c');wash.addColorStop(1,'#c18d5f');
  g.fillStyle=wash;g.fillRect(0,0,1536,864);
  for(let i=0;i<26000;i++){
    g.fillStyle=i%2?'#fff2d00c':'#7b4c2609';
    g.beginPath();g.ellipse(range(0,1536),range(0,864),range(2,20),range(.6,5),range(-.8,.8),0,7);g.fill();
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
/** Kenara doğru eriyen zemin. */
function fade(){
  const c=document.createElement('canvas');
  c.width=c.height=256;
  const g=c.getContext('2d')!,r=g.createRadialGradient(128,128,20,128,128,127);
  r.addColorStop(0,'#fff');r.addColorStop(.45,'#ffff');r.addColorStop(1,'#fff0');
  g.fillStyle=r;g.fillRect(0,0,256,256);
  return new T.CanvasTexture(c);
}

const lab:Lab={
  duration:60,
  async start({ctx,query,setView}){
    const kind=query.get('kind')??STORM,clip=query.get('clip')??'sergi',fight=clip==='dovus';
    const dragon=kind===STORM||kind===CROWN,tree=kind==='root-mother',stag=kind==='frost-stag',crane=!dragon&&!tree&&!stag;
    const boss:Guardian=dragon?new LastGuardian(new T.Vector3(),kind===CROWN):tree?new RootMother():stag?new FrostStag():new CliffCrane();
    const stage=dragon?DRAGON:tree?TREE:stag?STAG:CRANE,sun=new T.Vector3(...stage.sun).normalize();
    const dummy:Combatant={id:'player',team:'player',position:new T.Vector3(0,crane?11:0,dragon?-16:-11),radius:.45,height:1.8,
      hp:999,maxHp:999,alive:fight,hit(d){this.hp-=d.amount;}};
    ctx.combat.register(dummy);
    ctx.atmosphere.hour=Number(query.get('hour')??(fight?stage.hour:EXHIBIT_HOUR));
    const painter=new Painter(ctx),rng=ctx.rng.fork(kind);
    const home=REGION_IDS.indexOf(dragon?'ashcrown':tree?'rootlibrary':stag?'froststrait':'windteeth');
    painter.mood.source=(_x,_z,out)=>{out.fill(0);if(fight) out[home]=1;};
    await painter.init();
    const sheet=new T.Mesh(new T.PlaneGeometry(16,9),new T.MeshBasicMaterial({map:paper(rng.range),fog:false}));
    sheet.renderOrder=-10;
    sheet.visible=!fight;
    const floor=new T.Mesh(new T.CircleGeometry(fight?FIELD:46,64).rotateX(-Math.PI/2),
      fight?paintMaterial({color:stage.ground,brushScale:2.4}):paintMaterial({color:'#dcae80',map:fade(),transparent:true,brush:.6,brushScale:2}));
    floor.receiveShadow=true;
    ctx.scene.add(sheet,floor);
    await boss.init(ctx);
    const blow:Damage={source:'player',weapon:'staff',element:'wind',amount:60,stagger:.2,dir:new T.Vector3(),point:new T.Vector3()};
    let previous=0;
    let shot=query.get('aci');
    function frame(){
      setView(...(fight?stage.fight:clip==='calm'&&stage.calm&&(!shot||shot==='capraz')?stage.calm:stage.shots[shot??'capraz']??stage.shots.capraz));
    }
    function reset(){
      previous=0;
      painter.reset();
      dummy.hp=dummy.maxHp;
      if(tree) dummy.position.set(0,0,-12);
      boss.reset();
      if(!fight&&clip!=='sergi') boss.play(clip);
      if(fight&&crane) ctx.events.emit('player:fly',{on:true});
      frame();
    }
    /** Sergi ışığı saate bağlı değildir: önden, yukarıdan ve soldan gelir. */
    function light(){
      const c=ctx.camera as T.PerspectiveCamera;
      if(fight) return;
      paintUniforms.uSunDir.value.copy(sun);
      paintUniforms.uFogShape.value.w=0;
      const h=2*PAPER_AT*Math.tan(c.fov*Math.PI/360);
      sheet.quaternion.copy(c.quaternion);
      sheet.position.set(0,0,-PAPER_AT).applyQuaternion(c.quaternion).add(c.position);
      sheet.scale.set(h*c.aspect/16*1.02,h/9*1.02,1);
    }
    function provoke(t:number){
      const second=Math.floor(t)>Math.floor(previous);
      if(boss instanceof LastGuardian){
        const n=Math.floor(t/2);
        if(n>=3&&n>Math.floor(previous/2)){blow.point.copy(boss.weakPoints[(n-3)%4]);boss.hit(blow);}
      }else if(boss instanceof RootMother){
        const a=boss.group.rotation.y;
        dummy.position.set(-12*Math.sin(a),0,-12*Math.cos(a));
        setView([-38*Math.sin(a-.24),17,-38*Math.cos(a-.24)],[0,5,-.01],46);
        if(t>14&&second){
          blow.point.copy(boss.weakPoints[boss.bound[0]<42?0:boss.bound[1]<42?1:2]);
          blow.element=boss.room===1?'fire':'wind';
          boss.hit(blow);
        }
      }else if(stag&&t>=18&&second){
        blow.point.copy(boss.weakPoints[Math.floor((t-18)/2)%4]);
        boss.hit(blow);
      }else if(crane){
        if(previous<15&&t>=15) ctx.events.emit('story:flag',{flag:'windteeth.bells'});
        if(t>=16&&second){blow.point.copy(boss.weakPoints[0]);boss.hit(blow);}
      }
    }
    // çekim betiği aynı pozu başka açıdan görmek ve koruyucunun payını ölçmek için sayfayı yeniden açmaz
    Object.assign(window,{__aci:(name:string)=>{shot=name;frame();},__gizle:(on:boolean)=>{boss.group.visible=!on;}});
    reset();
    return {
      reset,
      update(dt:number,t:number){
        boss.update(dt);
        if(fight&&boss.alive) provoke(t);
        painter.update(dt,t);
        light();
        previous=t;
      },
      render(){light();painter.render();},
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;

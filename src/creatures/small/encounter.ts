import { MathUtils, Vector3 } from 'three';
import type { Combatant, Damage, Element, GameContext } from '../../contracts';

function species(hp:number, radius:number, height:number, speed:number, hover:number, weak:Element,
  windup:number, reach:number, area:number, power:number, element:Element|null) {
  return {hp,radius,height,speed,hover,weak,windup,reach,area,power,element};
}
export const speciesByKind = {
  'ink-hound':   species(46,.48,1.4,4.9,0,'fire',.64,2.6,1,12,null),
  'shell-back':  species(82,.83,1.35,2.2,0,'frost',.94,2.2,1.42,16,null),
  'whisper':     species(34,.46,1.2,3.6,1.36,'wind',.78,5,1.18,11,'wind'),
  'bell-warden': species(105,.84,2,1.8,0,'storm',1.18,1.95,1.84,29,null),
  'ice-fish':    species(48,.44,1.18,4.2,0,'fire',.76,2.85,1.24,15,'frost'),
  'ember-crow':  species(39,.49,1.12,5.6,1.92,'frost',.69,3.3,1.04,14,'fire'),
};
export type Kind = keyof typeof speciesByKind;
export const kinds = Object.keys(speciesByKind) as Kind[];
export type Species = ReturnType<typeof species>;
export interface Spawn { kind:Kind; x:number; z:number; yaw?:number }
/** Yerdeki işaret; `k` 0..1 vuruşa kalan pay. */
export interface Mark { x:number; z:number; r:number; k:number; hue:'warn'|'wave'|'fire' }
/** `stalk`: seçkinin kendine has hamlesine girişi. */
export type State = 'idle'|'roam'|'notice'|'run'|'stalk'|'prepare'|'attack'|'stun'|'scatter';
const ALERT=15, LEASH=22, STEP=.32, SAFE_NORMAL=.69, STAGGER=.78;
const NOTICE=.42, STRIKE=.32, OPEN=1.08, FREEZE=1.76, GAP=.46, LIMIT=2;
const FADE=.96, RETREAT=2.45, INNER_RING=3, MAX_SUBSTEP=.16, RESERVE=2.25;
const ARMORED_DAMAGE=.34, WEAK_DAMAGE=2, EXPOSED_DAMAGE=1.55;
const GOLDEN_ANGLE=Math.PI*(3-Math.sqrt(5)), GAIT_PER_METRE=5.1, PATROL_RADIUS=2;
const ease=(t:number)=>MathUtils.smoothstep(t,0,1);

export class Creature implements Combatant {
  readonly team='enemy';
  /** Olaylarda ve görevlerde geçen ad. */ readonly kind:string;
  /** Gövdesinin türü. */ readonly form:Kind;
  readonly spec:Species;
  readonly radius:number;
  readonly height:number;
  maxHp:number;
  /** Gövdenin büyüklüğü. */ size=1;
  /** Görünmezlik 0..1. */ veil=0;
  /** Seçkinin yerdeki işaretleri; sürü yalnız hedefini işaretler. */ readonly marks:Mark[]|null=null;
  marked=0;
  readonly position=new Vector3();
  readonly aim=new Vector3();
  readonly up=new Vector3();
  protected readonly targets:Combatant[]=[];
  protected readonly blow:Damage;
  private readonly normal=new Vector3();
  protected readonly death={target:this};
  protected readonly impact:{target:Creature;damage:Damage};
  protected readonly start=new Vector3();
  /** Kalan donma, sn. */ frozen=0;
  protected cooldown=0;
  private patrol=0;
  protected stunHeight=0;
  hp=0;
  state:State='idle';
  elapsed=0;
  ground=0;
  yaw=0;
  phase=0;
  stride=0;
  gait=0;
  broken=0;
  flash=0;
  ready=false;
  /** Uyanık değilken kimseyi kovalamaz: konuşma, sahne. */ awake=true;
  readonly spawn:Spawn;

  constructor(readonly ctx:GameContext, spawn:Spawn, readonly id:string, readonly index:number, spec:Species=speciesByKind[spawn.kind], kind:string=spawn.kind) {
    this.kind=kind;
    this.form=spawn.kind;
    this.spawn={...spawn};
    this.spec=spec;
    this.radius=this.spec.radius;
    this.height=this.spec.height;
    this.maxHp=this.spec.hp;
    this.blow={amount:this.spec.power,element:this.spec.element,weapon:null,source:'enemy',
      point:new Vector3(),dir:new Vector3(),stagger:this.kind==='bell-warden'?.85:.32};
    this.impact={target:this,damage:this.blow};
    this.reset();
  }

  reset(){
    const {x,z,yaw}=this.spawn;
    this.ground=this.surface(x,z,this.up);
    this.position.set(x,this.ground+this.spec.hover,z);
    this.hp=this.maxHp;
    this.yaw=yaw??0;
    this.phase=this.index*GOLDEN_ANGLE;
    this.gait=this.stride=this.cooldown=this.broken=this.flash=this.patrol=this.frozen=0;
    this.enter('idle');
  }

  /** Havuzdaki birim yeni yerinde doğar; seçkinin yanındakinin canı azdır. */
  settle(x:number,z:number,yaw:number,hp=this.spec.hp){
    Object.assign(this.spawn,{x,z,yaw});
    this.maxHp=hp;
    this.reset();
  }
  /** Gösterisiz ortadan kalkar; çizilmez, vurulmaz. */
  vanish(){
    this.hp=0;
    this.enter('scatter');
    this.elapsed=FADE;
  }

  get alive(){return this.hp>0;}
  get gone(){return this.fade>=1;}
  get busy(){return this.state==='prepare'||this.state==='attack';}
  get exposed(){return this.state==='stun';}
  get charge(){return this.state==='prepare'?this.elapsed/this.spec.windup:0;}
  get thrust(){return this.state==='attack'?Math.min(1,this.elapsed/STRIKE):0;}
  get fade(){return this.alive?0:Math.min(1,this.elapsed/FADE);}

  protected enter(state:State){
    this.state=state;
    this.elapsed=0;
    this.ready=false;
    if(state==='stun'){
      this.cooldown=OPEN+GAP;
      this.stunHeight=this.position.y-this.ground;
    }
  }

  hit(d:Damage){
    if(!this.alive || d.source==='enemy' || d.amount<=0) return;
    const weak=d.element===this.spec.weak;
    const armor=this.form==='shell-back' && !this.exposed && !this.broken;
    const factor=weak ? WEAK_DAMAGE : armor ? ARMORED_DAMAGE : 1;
    this.hp=Math.max(0,this.hp-d.amount*factor*(this.exposed ? EXPOSED_DAMAGE : 1));
    this.flash=.17;
    if(weak) this.broken=FREEZE;
    const lethal=this.hp===0;
    if(lethal) this.enter('scatter');
    else if(weak || d.stagger>=STAGGER && !armor) this.enter('stun');
    this.impact.damage=d;
    this.ctx.events.emit('combat:hit',this.impact);
    if(lethal) this.ctx.events.emit('combat:death',this.death);
  }

  /** Buz: olduğu yerde kalır, çözülünce sersemler. */
  freeze(seconds:number){
    if(!this.alive || this.spec.element==='frost') return;
    this.frozen=Math.max(this.frozen,seconds);
    if(this.state!=='stun') this.enter('stun');
  }

  protected surface(x:number,z:number,normal:Vector3){
    const terrain=this.ctx.terrain, y=terrain.heightAt(x,z);
    if(this.form==='ice-fish'){
      const water=terrain.waterAt(x,z);
      if(water>y){
        normal.set(0,1,0);
        return water;
      }
    }
    terrain.normalAt(x,z,normal);
    return y;
  }

  protected safe(x:number,z:number,base:number){
    const y=this.surface(x,z,this.normal);
    return Math.abs(y-base)<=STEP && this.normal.y>=SAFE_NORMAL;
  }

  protected move(dx:number,dz:number){
    const p=this.position, x=p.x+dx, z=p.z+dz;
    const length=Math.hypot(dx,dz);
    if(length<1e-6) return true;
    const ahead=this.radius*.72/length;
    if(!this.safe(x+dx*ahead,z+dz*ahead,this.ground) || !this.safe(x,z,this.ground)) return false;
    const lift=p.y-this.ground;
    this.ground=this.surface(x,z,this.up);
    p.set(x,this.ground+lift,z);
    this.stride+=length*GAIT_PER_METRE/this.size;
    return true;
  }

  protected face(dx:number,dz:number,dt:number,rate=9){
    if(dx===0 && dz===0) return;
    const turn=Math.atan2(-dx,-dz)-this.yaw;
    this.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*rate);
  }

  /** Evinden uzaklaşmamış, uçmayan en yakın oyuncu. */
  protected seek(alert:number, leash:number, above:number):Combatant|undefined {
    const p=this.position, home=this.spawn;
    this.ctx.combat.query(p,alert,'player',this.targets);
    let prey:Combatant|undefined, distance=Infinity;
    for(let i=0;i<this.targets.length;i++){
      const target=this.targets[i];
      const d=p.distanceTo(target.position);
      if(d<distance && Math.hypot(target.position.x-home.x,target.position.z-home.z)<leash &&
        Math.abs(target.position.y-this.ground)<above){
        distance=d;
        prey=target;
      }
    }
    return prey;
  }

  /** Evinin çevresinde gezinir; uzaktaysa döner. */
  protected wander(dt:number,pace=1){
    const p=this.position, home=this.spawn;
    if(this.state!=='idle' && this.state!=='roam') this.enter('roam');
    if(this.state==='idle'){
      if(this.elapsed>1+.23*(this.index%6)) this.enter('roam');
      return;
    }
    const a=this.index*GOLDEN_ANGLE+this.patrol*1.9;
    const dx=home.x+Math.sin(a)*PATROL_RADIUS-p.x, dz=home.z+Math.cos(a)*PATROL_RADIUS-p.z;
    const d=Math.hypot(dx,dz);
    this.face(dx,dz,dt);
    const speed=d>PATROL_RADIUS*2?pace:1;
    if(d<.12 || !this.move(dx*speed*dt/d,dz*speed*dt/d)){
      this.patrol++;
      this.enter('idle');
    }
  }

  private hunt(dt:number, waiting:boolean){
    const p=this.position, prey=this.seek(ALERT,LEASH,this.spec.hover+1.8);
    if(!prey){ this.wander(dt); return; }
    const target=prey.position, dx=target.x-p.x, dz=target.z-p.z;
    this.face(dx,dz,dt);
    if(this.state==='idle'||this.state==='roam') this.enter('notice');
    if(this.state==='notice' && this.elapsed>=NOTICE) this.enter('run');
    if(this.state!=='run') return;
    const d=Math.hypot(dx,dz);
    const range=this.spec.reach;
    if(waiting && d<range+RETREAT){
      const scale=dt*Math.min(2.6,this.spec.speed)/Math.max(.01,d);
      this.move((-dx+dz*.37)*scale,(-dz-dx*.37)*scale);
    } else if(d>range){
      const step=Math.min(this.spec.speed*dt,d-range*.96)/d;
      this.move(dx*step,dz*step);
    } else if(this.cooldown<=0){
      this.aim.copy(target);
      this.ready=true;
    }
  }

  prepare(){
    this.enter('prepare');
    this.start.copy(this.position);
    const dx=this.aim.x-this.position.x, dz=this.aim.z-this.position.z;
    if(dx||dz) this.yaw=Math.atan2(-dx,-dz);
  }

  private attack(){
    const p=this.position, ctx=this.ctx, r=this.spec.area;
    if(this.form!=='whisper'){
      const t=ease(this.thrust)*Math.max(0,1-this.radius/Math.max(.01,this.spec.reach));
      const x=MathUtils.lerp(this.start.x,this.aim.x,t), z=MathUtils.lerp(this.start.z,this.aim.z,t);
      const dx=x-p.x, dz=z-p.z;
      const n=Math.ceil(Math.hypot(dx,dz)/MAX_SUBSTEP);
      for(let i=0;i<n;i++) if(!this.move(dx/n,dz/n)) break;
    }
    if(this.thrust<1) return;
    if(this.form==='whisper'||Math.hypot(p.x-this.aim.x,p.z-this.aim.z)<=r+this.radius){
      ctx.atmosphere.impulse(this.aim.x,this.aim.z,r*1.6,1,.28);
      ctx.combat.query(this.aim,r,'player',this.targets);
      for(let i=0;i<this.targets.length;i++){
        const player=this.targets[i];
        this.blow.point.copy(player.position);
        this.blow.dir.subVectors(player.position,this.start).normalize();
        player.hit(this.blow);
      }
    }
    this.enter('stun');
  }

  separate(units:Creature[],dt:number){
    if(!this.alive || this.busy || this.exposed) return;
    let x=0,z=0;
    for(let i=0;i<units.length;i++){
      const other=units[i];
      if(other===this || !other.alive || Math.abs(other.position.y-this.position.y)>1.3) continue;
      const dx=this.position.x-other.position.x, dz=this.position.z-other.position.z;
      const span=this.radius+other.radius+.49, d2=dx*dx+dz*dz;
      if(d2>=span*span) continue;
      const strength=span/Math.sqrt(Math.max(.0001,d2))-1;
      x+=dx*strength;
      z+=dz*strength;
    }
    if(x||z){
      const gain=Math.min(4,3/Math.hypot(x,z))*dt;
      this.move(x*gain,z*gain);
    }
  }

  update(dt:number, exhibit=false, waiting=false){
    this.elapsed+=dt;
    this.ready=false;
    this.flash=Math.max(0,this.flash-dt);
    if(!this.alive){
      if(this.form==='ice-fish') this.position.y=MathUtils.damp(this.position.y,this.ground,10,dt);
      return;
    }
    this.phase+=dt;
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.broken=Math.max(0,this.broken-dt);
    this.frozen=Math.max(0,this.frozen-dt);
    // Büyü iter: yer, bedenin yeni durduğu noktadan okunur.
    this.ground=this.surface(this.position.x,this.position.z,this.up);
    if(this.frozen>0){
      this.phase-=dt; this.elapsed=Math.min(this.elapsed,OPEN*.5);
    }
    const stride=this.stride;
    this.think(dt,exhibit,waiting);
    this.gait=MathUtils.damp(this.gait,this.stride===stride?0:1,16,dt);
    this.position.y=this.ground+this.rise(exhibit);
  }

  protected think(dt:number,exhibit:boolean,waiting:boolean){
    if(this.state==='stun'){
      if(this.elapsed>=OPEN && !this.broken) this.enter('idle');
    } else if(this.state==='prepare'){
      if(this.elapsed>=this.spec.windup) this.enter('attack');
    } else if(this.state==='attack') this.attack();
    else if(!exhibit) this.hunt(dt,waiting);
  }

  /** Gövdenin yerden yüksekliği. */
  protected rise(exhibit:boolean):number {
    let lift=this.spec.hover;
    if(lift){
      const dive=this.form==='ember-crow'?ease(this.thrust):0;
      const loading=this.state==='attack'?1-this.thrust:this.charge;
      lift=(lift+.15*Math.sin(3.5*this.phase)+loading*.34)*(1-.84*dive);
      if(this.exposed){
        const rest=lift*(.16+.84*ease(this.elapsed/OPEN));
        lift=MathUtils.lerp(this.stunHeight,rest,ease(this.elapsed/.18));
      }
    } else if(this.form==='ice-fish' && !exhibit){
      const breach=this.exposed?1-ease(this.elapsed/OPEN):this.state==='prepare'?ease(this.charge*3):+this.busy;
      lift=-.86+breach*(1.08+.6*Math.sin(this.thrust*Math.PI));
    }
    return lift;
  }
}

export class Encounter {
  readonly units:Creature[];
  /** Sahnedekiler; havuz kullanan burayı doldurur. */ live:Creature[];
  private next=0;
  private delay=0;
  private queueTime=0;
  constructor(ctx:GameContext, spawns:readonly Spawn[], id:string, elites:readonly Creature[]=[]){
    this.units=[...spawns.map((s,i)=>new Creature(ctx,s,id+'-'+i,i)),...elites];
    this.live=[...this.units];
  }
  reset(){
    this.next=this.delay=this.queueTime=0;
    for(let i=0;i<this.units.length;i++) this.units[i].reset();
  }
  step(dt:number,exhibit=false){
    this.delay=Math.max(0,this.delay-dt);
    const units=this.live;
    let count=0;
    for(let i=0;i<units.length;i++){
      const rank=(i+units.length-this.next)%units.length;
      units[i].update(dt,exhibit||!units[i].awake,rank>=INNER_RING && this.queueTime<RESERVE);
      if(units[i].busy) count++;
    }
    if(!exhibit) for(let i=0;i<units.length;i++) units[i].separate(units,dt);
    this.queueTime+=dt;
    if(count>=LIMIT || this.delay>0) return;
    for(let offset=0;offset<units.length;offset++){
      const i=(this.next+offset)%units.length;
      if(!units[i].ready){
        if(units[i].state==='run' && this.queueTime<RESERVE) return;
        continue;
      }
      units[i].prepare();
      this.next=(i+1)%units.length;
      this.delay=GAP;
      this.queueTime=0;
      break;
    }
  }
}

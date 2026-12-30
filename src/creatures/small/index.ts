import type { GameContext, Quality, System } from '../../contracts';
import { Elite } from './elite';
import { Encounter, type Kind, type Spawn } from './encounter';
import { Effects } from './stagecraft';
import { loadView } from './view';

export { Den } from './den';
export { BREEDS, Elite, eliteKind, eliteOf } from './elite';
export { kinds, speciesByKind, type Spawn, type Kind } from './encounter';

export class SmallCreatures implements System {
  private unregister:(()=>void)[]=[];
  private view!:Awaited<ReturnType<typeof loadView>>;
  fight!:Encounter;
  exhibit=false;
  private effects:Effects|null=null;

  constructor(private readonly spawns:readonly Spawn[],readonly id='small',private readonly elites:readonly Kind[]=[]){}

  async init(ctx:GameContext){
    this.effects=this.elites.length?new Effects(ctx,ctx.scene):null;
    this.fight=new Encounter(ctx,this.spawns,this.id,this.elites.map((kind,i)=>Object.assign(new Elite(ctx,kind,this.id+'-seckin-'+i,i),{craft:this.effects})));
    this.view=await loadView(ctx,this.fight.units);
    this.unregister=this.fight.units.map(unit=>ctx.combat.register(unit));
    this.setQuality(ctx.quality);
    this.view.draw();
  }
  setQuality(q:Quality){this.view.setQuality(q);}
  reset(){this.fight.reset();this.view.draw();}
  update(dt:number){
    this.fight.step(dt,this.exhibit);
    this.effects?.update(dt);
    this.view.draw();
  }
  dispose(){
    for(const unregister of this.unregister) unregister();
    this.view.dispose();
    this.effects?.dispose();
  }
}

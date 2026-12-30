import * as T from 'three';

const UP=new T.Vector3(0,1,0),direction=new T.Vector3();
/** Kare başına yeniden doldurulan örnekler; malzeme verilmezse düz renkle çizilir. */
export class Instances<M extends T.Material=T.MeshBasicMaterial> extends T.InstancedMesh<T.BufferGeometry,M>{
  private readonly t=new T.Object3D();
  private readonly tint=new T.Color();
  constructor(parent:T.Object3D,geo:T.BufferGeometry,count:number,opacity=1,material?:M){
    super(geo,material??new T.MeshBasicMaterial({transparent:opacity<1,opacity,depthWrite:opacity===1,side:T.DoubleSide,forceSinglePass:true}) as unknown as M,count);
    parent.add(this);
    this.frustumCulled=false;
    this.clearInstances();
  }
  clearInstances(){
    this.count=0;
    this.instanceMatrix.needsUpdate=true;
    if(this.instanceColor) this.instanceColor.needsUpdate=true;
  }
  addAt(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0,order:T.EulerOrder='XYZ'){
    this.t.position.set(x,y,z);
    this.t.scale.set(w,h,d);
    this.t.rotation.set(rx,ry,rz,order);
    this.put(c);
  }
  /** Yönü dördeyle verilen örnek. */
  addTurned(p:T.Vector3,q:T.Quaternion,size:number,c:number){
    this.t.position.copy(p);
    this.t.scale.setScalar(size);
    this.t.quaternion.copy(q);
    this.put(c);
  }
  addShaped(p:T.Vector3,q:T.Quaternion,w:number,h:number,d:number,c:number){
    this.t.position.copy(p);
    this.t.scale.set(w,h,d);
    this.t.quaternion.copy(q);
    this.put(c);
  }
  segment(from:T.Vector3,to:T.Vector3,width:number,color:number){
    this.t.position.lerpVectors(from,to,.5);
    this.t.scale.set(width,from.distanceTo(to)+width*.48,width);
    this.t.quaternion.setFromUnitVectors(UP,direction.subVectors(to,from).normalize());
    this.put(color);
  }
  private put(c:number){
    this.t.updateMatrix();
    this.setMatrixAt(this.count,this.t.matrix);
    this.setColorAt(this.count++,this.tint.setHex(c));
  }
  dispose(){
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    super.dispose();
    return this;
  }
}

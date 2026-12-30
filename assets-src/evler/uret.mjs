// node assets-src/evler/uret.mjs kucuk|atolye|degirmen|han|koy-ev|koy-dukkan|dis-ev|dis-can [--shot] [--bench]
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const [name,...args] = process.argv.slice(2);
const work = 'shots/' + name, py = process.env.PYTHON ?? 'python';
function run(program,...params) {
  const result = spawnSync(program,params,{stdio:'inherit',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  if (result.error || result.status) process.exit(1);
}
if (!existsSync('shots/ev/atlas.png')) run(py,'assets-src/ev/resim.py');
run(py,'-B',`assets-src/evler/${name}.py`,...args);
const meta = work+'/model.json';
run(process.execPath,'assets-src/ev/paket.mjs',meta,work+'/atlas.webp',...JSON.parse(readFileSync(meta)).keys.map(k=>work+'/'+k+'.bin'));
const {out} = JSON.parse(readFileSync(meta));
const weigh = file => {
  const glb = readFileSync(file), model = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  return {triangles:model.meshes.reduce((n,m)=>n+model.accessors[m.primitives[0].indices].count/3,0),bytes:glb.length};
};
const far = weigh(out), near = weigh(out.replace('.glb','-yakin.glb')), bytes = near.bytes+far.bytes;
console.log({near:near.triangles,far:far.triangles,bytes});
if (near.triangles>25000 || far.triangles>3000 || bytes>1500000) process.exitCode=1;
if (args.includes('--shot')) run(process.execPath,'assets-src/evler/kanit.mjs',name,...args.filter(a=>a==='--bench'));

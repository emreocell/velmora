/** En küçük lab örneği; yeni lab yazarken kopyala. */
import * as THREE from 'three';
import type { Lab } from '../contracts';

const lab: Lab = {
  duration: 4,
  async start({ ctx, setView }) {
    ctx.scene.background = new THREE.Color('#2b3158');
    const sun = new THREE.DirectionalLight('#ffe2a3', 3); sun.position.set(4, 6, 3);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: '#e3b34a' }));
    ctx.scene.add(sun, new THREE.HemisphereLight('#8fb7ff', '#6f8f3c', 1), box);
    setView([5, 3, 6], [0, 0, 0]);
    return { update: (_dt, t) => { box.rotation.y = t; }, reset: () => { box.rotation.y = 0; } };
  },
};
export default lab;

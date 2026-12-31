import { InstancedMesh, Mesh, MeshStandardMaterial, ShaderMaterial, Vector3, type Object3D, type Scene } from 'three';

/** Taşın kameraya giren örneklerini merkezlerine doğru söndürür. */
function softenDebris(mesh: InstancedMesh, m: MeshStandardMaterial): void {
  if (m.flatShading) {
    const p = mesh.geometry.getAttribute('position'), n = mesh.geometry.getAttribute('normal');
    const face = new Vector3(), radial = new Vector3(), bevel = .65;
    for (let i = 0; i < n.count; i++) {
      face.fromBufferAttribute(n, i).lerp(radial.fromBufferAttribute(p, i).normalize(), bevel).normalize();
      n.setXYZ(i, face.x, face.y, face.z);
    }
    m.flatShading = false;
  }
  m.emissive.set('#28213d');
  const paint = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-arena';
  m.onBeforeCompile = (shader, renderer) => {
    paint.call(m, shader, renderer);
    const begin = '#include <begin_vertex>';
    shader.vertexShader = shader.vertexShader.replace(begin, `${begin}
      float rockDepth = -(modelViewMatrix * instanceMatrix[3]).z;
      transformed *= smoothstep(3.5, 8., rockDepth);`);
  };
  m.needsUpdate = true;
}

/** Arena havuzu yenilense de yalnız yeni parçalar bir kez işlenir. */
export function clearSight(scene: Scene, player: Vector3): () => void {
  const fade = (object: Object3D): void => {
    if (!(object instanceof Mesh)) return;
    const m = object.material;
    if (object instanceof InstancedMesh && m instanceof MeshStandardMaterial) {
      softenDebris(object, m); return;
    }
    if (!(m instanceof ShaderMaterial) || !m.transparent || !m.premultipliedAlpha || m.polygonOffset || m.uniforms.uDuelFeet) return;
    const output = '#include <colorspace_fragment>';
    if (!m.fragmentShader.includes(output)) return;
    m.uniforms.uDuelFeet = { value: player };
    const globe = m.uniforms.uPhase && m.uniforms.uGone && !m.depthWrite;
    if (globe) m.uniforms.uDuelCenter = { value: object.position };
    m.needsUpdate = true;
    // Ekranın kenarında alevin doku ve yönü kalsın.
    const edge = 'varying vec2 vDuelClip;\n';
    m.vertexShader = edge + m.vertexShader.replace(/void main\s*\(/, 'void duelVertex(')
      + '\nvoid main(){ duelVertex(); vDuelClip = gl_Position.xy; }';
    m.fragmentShader = edge + 'uniform vec3 uDuelFeet, uDuelCenter;\n' + m.fragmentShader.replace(output, `
      {
        float heroDepth = -(viewMatrix * vec4(uDuelFeet + vec3(0., .9, 0.), 1.)).z;
        float depth = 1. / gl_FragCoord.w;
        float beyond = depth - max(3., heroDepth);
        float rim = smoothstep(.36, 1.1, length(vDuelClip * gl_FragCoord.w));
        float visible = mix(smoothstep(-.3, 2.4, beyond), smoothstep(1., 5., depth), .55 * rim);
        ${globe ? 'visible *= mix(.07 + rim * .16, 1., smoothstep(5., 15., distance(uDuelCenter, cameraPosition)));' : ''}
        if (visible < .01) discard;
        gl_FragColor *= visible;
      }
      ${output}`);
  };
  type Child = { child: Object3D };
  const added = ({ child }: Child): void => child.traverse(fade);
  const watch = (group: Object3D): void => {
    if (group.name !== 'spells') return;
    group.traverse(fade);
    group.addEventListener('childadded', added);
  };
  const enter = ({ child }: Child): void => watch(child);
  const leave = ({ child }: Child): void => child.removeEventListener('childadded', added);
  scene.children.forEach(watch);
  scene.addEventListener('childadded', enter);
  scene.addEventListener('childremoved', leave);
  return () => {
    scene.removeEventListener('childadded', enter);
    scene.removeEventListener('childremoved', leave);
    for (const child of scene.children) child.removeEventListener('childadded', added);
  };
}

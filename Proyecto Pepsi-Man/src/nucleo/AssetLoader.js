import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildPepsimanClips } from '../arte/pepsimanClips.js';

export const MODEL_URL = new URL('../../model/pepsiman.glb', import.meta.url).href;

// Carga el modelo principal (model/pepsiman.glb) y le adapta los 6 movimientos del juego
// (Run nativo + Jump, Slide, Stumble, Victory e Idle).
export async function loadInkaMan() {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(MODEL_URL);
  const clips = buildPepsimanClips(gltf.scene, gltf.animations);
  gltf.scene.rotation.y = Math.PI;
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });
  return { root: gltf.scene, clips, source: 'pepsiman.glb' };
}

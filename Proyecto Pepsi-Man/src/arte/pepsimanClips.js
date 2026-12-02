import * as THREE from 'three';

// Adapta el esqueleto Auto-Rig Pro de model/pepsiman.glb (71 huesos):
// Nota importante: GLTFLoader aplica THREE.PropertyBinding.sanitizeNodeName() y elimina los puntos '.'
// de los nombres de nodos ('root.x_01' -> 'rootx_01'). Por eso resolvemos cada hueso con sanitizeNodeName
// y creamos todos los KeyframeTrack usando el bone.name real del nodo en Three.js.

const RAW_BONE_MAP = {
  hips: 'root.x_01',
  spine1: 'spine_01.x_02',
  spine2: 'spine_02.x_03',
  neck: 'neck.x_04',
  head: 'head.x_05',
  armL: 'arm_stretch.l_035',
  foreArmL: 'forearm_stretch.l_037',
  armR: 'arm_stretch.r_010',
  foreArmR: 'forearm_stretch.r_012',
  legL: 'thigh_stretch.l_058',
  shinL: 'leg_stretch.l_060',
  legR: 'thigh_stretch.r_064',
  shinR: 'leg_stretch.r_066',
};

const ORDER = [
  'hips', 'spine1', 'spine2', 'neck', 'head',
  'armL', 'foreArmL', 'armR', 'foreArmR',
  'legL', 'shinL', 'legR', 'shinR',
];

const _qParentInv = new THREE.Quaternion();
const _qWorld = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qDown = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

function findNode(nodes, rawName) {
  const sanitized = THREE.PropertyBinding.sanitizeNodeName(rawName);
  return nodes[sanitized] || nodes[rawName] || nodes[rawName.replace(/\./g, '')] || null;
}

export function buildPepsimanClips(gltfScene, gltfAnimations = []) {
  const clips = [];

  // 1. Tomar el clip nativo 'run' de pepsiman.glb y renombrarlo a 'Run'
  const nativeRun = gltfAnimations.find((c) => c.name.toLowerCase() === 'run') || gltfAnimations[0];
  if (nativeRun) {
    const runClone = nativeRun.clone();
    runClone.name = 'Run';
    clips.push(runClone);
  }

  // Indexar todos los nodos del gltf.scene por su nombre real en Three.js
  const nodes = {};
  gltfScene.traverse((o) => {
    if (o.name) nodes[o.name] = o;
  });

  const rig = {};
  for (const [key, rawName] of Object.entries(RAW_BONE_MAP)) {
    const found = findNode(nodes, rawName);
    if (!found) {
      console.warn('[pepsimanClips] No se encontró el hueso:', rawName, 'sanitized:', THREE.PropertyBinding.sanitizeNodeName(rawName));
      return clips;
    }
    rig[key] = found;
  }

  // Guardar pose de reposo original (antes de rotar gltfScene 180° en Y)
  gltfScene.updateMatrixWorld(true);
  const restQuats = new Map();
  gltfScene.traverse((o) => {
    restQuats.set(o, o.quaternion.clone());
  });
  const restHipsPos = rig.hips.position.clone(); // ~ [0, -0.225, 92.714] (en cm)

  // Extraer pose atlética de dedos/manos del primer frame de 'run' y el resto de huesos auxiliares en rest pose
  const animatedNames = new Set(Object.values(rig).map((b) => b.name));
  const extraQuatTracks = [];
  if (nativeRun) {
    for (const tr of nativeRun.tracks) {
      if (!tr.name.endsWith('.quaternion')) continue;
      const boneName = tr.name.slice(0, -'.quaternion'.length);
      if (animatedNames.has(boneName)) continue;
      if (/^(thumb|index|middle|ring|pinky|hand)/.test(boneName) && tr.values.length >= 4) {
        extraQuatTracks.push({
          boneName,
          q: [tr.values[0], tr.values[1], tr.values[2], tr.values[3]],
        });
      } else if (nodes[boneName]) {
        const rq = restQuats.get(nodes[boneName]);
        if (rq) extraQuatTracks.push({ boneName, q: [rq.x, rq.y, rq.z, rq.w] });
      }
    }
  }

  // Rota un hueso en espacio del personaje (frente = +Z, arriba = +Y, izq = +X)
  function applyCharRot(bone, pitchAngle, armDropZ = 0) {
    bone.parent.updateWorldMatrix(true, false);
    bone.updateWorldMatrix(false, false);
    bone.parent.getWorldQuaternion(_qParentInv).invert();
    bone.getWorldQuaternion(_qWorld);

    _qDelta.identity();
    if (armDropZ !== 0) {
      // Baja el brazo desde la T-pose (+X / -X) hacia los costados (-Y)
      _qDown.setFromAxisAngle(_axisZ, armDropZ);
      _qDelta.premultiply(_qDown);
    }
    if (pitchAngle !== 0) {
      // -pitchAngle alrededor de +X mueve extremidades colgantes hacia adelante (+Z)
      // e inclina columna/pelvis hacia atrás (-Z) cuando pitchAngle > 0
      _qPitch.setFromAxisAngle(_axisX, -pitchAngle);
      _qDelta.premultiply(_qPitch);
    }

    _qWorld.premultiply(_qDelta);
    bone.quaternion.copy(_qParentInv).multiply(_qWorld);
    bone.updateMatrixWorld(true);
  }

  function makeRetargetedClip(name, duration, times, spec) {
    const outQuats = {};
    for (const k of ORDER) outQuats[k] = [];
    const outHipsPos = [];

    for (let ti = 0; ti < times.length; ti++) {
      for (const [obj, q] of restQuats.entries()) obj.quaternion.copy(q);
      rig.hips.position.copy(restHipsPos);
      gltfScene.updateMatrixWorld(true);

      // Altura de cadera en metros -> convertir a cm en eje Z local de rootx_01
      const hyMeters = spec.hipsY ? spec.hipsY[ti] : 0.927;
      rig.hips.position.set(restHipsPos.x, restHipsPos.y, hyMeters * 100);
      outHipsPos.push(rig.hips.position.x, rig.hips.position.y, rig.hips.position.z);

      const hipsAng = spec.hipsPitch ? spec.hipsPitch[ti] : (spec.torso ? spec.torso[ti] * 0.35 : 0);
      const spineAng = spec.hipsPitch ? (spec.torso ? spec.torso[ti] : 0) : (spec.torso ? spec.torso[ti] * 0.65 : 0);
      const headAng = spec.head ? spec.head[ti] : 0;
      const armSpread = spec.armSpread ? spec.armSpread[ti] : 1.26;

      // Evaluar en orden padre -> hijo
      applyCharRot(rig.hips, hipsAng);
      applyCharRot(rig.spine1, spineAng * 0.55);
      applyCharRot(rig.spine2, spineAng * 0.45);
      applyCharRot(rig.neck, headAng * 0.4);
      applyCharRot(rig.head, headAng * 0.6);

      applyCharRot(rig.armL, spec.armL ? spec.armL[ti] : 0, -armSpread);
      applyCharRot(rig.foreArmL, spec.foreArmL ? spec.foreArmL[ti] : 0, 0);

      applyCharRot(rig.armR, spec.armR ? spec.armR[ti] : 0, +armSpread);
      applyCharRot(rig.foreArmR, spec.foreArmR ? spec.foreArmR[ti] : 0, 0);

      applyCharRot(rig.legL, spec.legL ? spec.legL[ti] : 0, 0);
      applyCharRot(rig.shinL, spec.shinL ? spec.shinL[ti] : 0, 0);

      applyCharRot(rig.legR, spec.legR ? spec.legR[ti] : 0, 0);
      applyCharRot(rig.shinR, spec.shinR ? spec.shinR[ti] : 0, 0);

      for (const k of ORDER) {
        const q = rig[k].quaternion;
        outQuats[k].push(q.x, q.y, q.z, q.w);
      }
    }

    // Restaurar rest pose limpia
    for (const [obj, q] of restQuats.entries()) obj.quaternion.copy(q);
    rig.hips.position.copy(restHipsPos);
    gltfScene.updateMatrixWorld(true);

    const tracks = [
      new THREE.VectorKeyframeTrack(`${rig.hips.name}.position`, times, outHipsPos),
    ];
    for (const k of ORDER) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${rig[k].name}.quaternion`, times, outQuats[k]));
    }
    for (const fp of extraQuatTracks) {
      const vals = [];
      for (let ti = 0; ti < times.length; ti++) vals.push(...fp.q);
      tracks.push(new THREE.QuaternionKeyframeTrack(`${fp.boneName}.quaternion`, times, vals));
    }

    return new THREE.AnimationClip(name, duration, tracks);
  }

  // 2. Jump (salto heroico con rodilla arriba y brazos alzados)
  clips.push(makeRetargetedClip('Jump', 0.4, [0, 0.14, 0.4], {
    hipsPitch: [-0.08, -0.05, -0.02],
    torso: [-0.10, -0.05, -0.02],
    legL: [0.25, 1.05, 0.90],
    legR: [0.15, -0.45, -0.35],
    shinL: [-0.30, -1.15, -0.90],
    shinR: [-0.25, -0.50, -0.40],
    armL: [0.4, 2.65, 2.50],
    armR: [0.4, 2.65, 2.50],
    foreArmL: [0.6, 0.35, 0.30],
    foreArmR: [0.6, 0.35, 0.30],
    armSpread: [1.18, 0.92, 0.92],
    hipsY: [0.84, 0.96, 0.96],
  }));

  // 3. Slide (barrida clásica a ras del suelo al pulsar S / Abajo)
  clips.push(makeRetargetedClip('Slide', 0.7, [0, 0.10, 0.7], {
    hipsPitch: [0, 0.68, 0.68],
    torso: [0, 0.44, 0.44],
    head: [0, -0.68, -0.68],
    legL: [0.15, 0.80, 0.80],
    shinL: [-0.10, -0.12, -0.12],
    legR: [0.10, 0.72, 0.72],
    shinR: [-0.20, -1.05, -1.05],
    armL: [0.2, -0.55, -0.55],
    foreArmL: [0.5, 0.45, 0.45],
    armR: [0.2, 1.15, 1.15],
    foreArmR: [0.5, 0.85, 0.85],
    armSpread: [1.20, 1.02, 1.02],
    hipsY: [0.86, 0.36, 0.35],
  }));

  // 4. Stumble (tropiezo al chocar con un obstáculo)
  clips.push(makeRetargetedClip('Stumble', 0.8, [0, 0.22, 0.52, 0.8], {
    hipsPitch: [0, -0.35, -0.25, -0.05],
    torso: [0, -0.55, -0.40, -0.08],
    head: [0, 0.35, 0.25, 0],
    legL: [0, 0.65, 0.40, 0.1],
    legR: [0, -0.35, 0.20, -0.1],
    shinL: [0, -0.65, -0.45, -0.15],
    shinR: [0, -0.75, -0.50, -0.15],
    armL: [0, 1.9, 2.1, 0.2],
    armR: [0, 2.2, 1.8, 0.2],
    foreArmL: [0.4, 0.6, 0.5, 0.6],
    foreArmR: [0.4, 0.6, 0.5, 0.6],
    armSpread: [1.2, 0.9, 0.95, 1.2],
    hipsY: [0.88, 0.58, 0.62, 0.88],
  }));

  // 5. Victory (celebración al cruzar la meta)
  clips.push(makeRetargetedClip('Victory', 1.0, [0, 0.5, 1.0], {
    hipsPitch: [0.04, 0.08, 0.04],
    torso: [0.06, 0.12, 0.06],
    armL: [2.65, 2.95, 2.65],
    armR: [2.95, 2.65, 2.95],
    foreArmL: [0.45, 0.2, 0.45],
    foreArmR: [0.2, 0.45, 0.2],
    armSpread: [0.85, 0.78, 0.85],
    legL: [0.12, -0.05, 0.12],
    legR: [-0.05, 0.12, -0.05],
    shinL: [-0.2, -0.1, -0.2],
    shinR: [-0.1, -0.2, -0.1],
    hipsY: [0.92, 1.04, 0.92],
  }));

  // 6. Idle (espera atlética respirando en el menú y en la cuenta regresiva 3-2-1)
  clips.push(makeRetargetedClip('Idle', 2.0, [0, 1.0, 2.0], {
    hipsPitch: [-0.04, -0.06, -0.04],
    torso: [-0.06, -0.10, -0.06],
    head: [0.06, 0.10, 0.06],
    legL: [0.18, 0.22, 0.18],
    legR: [-0.06, -0.10, -0.06],
    shinL: [-0.26, -0.32, -0.26],
    shinR: [-0.16, -0.22, -0.16],
    armL: [0.18, 0.26, 0.18],
    armR: [-0.10, -0.04, -0.10],
    foreArmL: [1.05, 1.15, 1.05],
    foreArmR: [1.05, 1.15, 1.05],
    armSpread: [1.22, 1.18, 1.22],
    hipsY: [0.90, 0.87, 0.90],
  }));

  return clips;
}

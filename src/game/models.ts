import * as THREE from 'three';
import {
  createPressureGaugeCanvas,
  createWoodBumpCanvas,
  createWoodTextureCanvas,
} from './carpetTextures';

export interface ModelAssetBag {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

export interface WasherGunBuild {
  anchor: THREE.Group;
  pivot: THREE.Group;
  body: THREE.Group;
  trigger: THREE.Mesh;
  nozzleTip: THREE.Object3D;
  tipRingMat: THREE.MeshStandardMaterial;
  gaugeNeedle?: THREE.Object3D;
}

/**
 * Helper to create a plump matte clay/vinyl toy tassel bundle hanging vertically.
 */
function buildChunkyClayTassel(
  track: <T extends THREE.BufferGeometry>(g: T) => T,
  mat: THREE.Material,
  knotMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();

  // Plump rounded knot collar bead at top
  const knot = new THREE.Mesh(track(new THREE.SphereGeometry(0.052 * scale, 14, 12)), knotMat);
  knot.scale.set(1.08, 0.85, 1.08);
  g.add(knot);

  // Sculpted chunky skirt cone
  const skirtPts = [
    new THREE.Vector2(0.001, -0.30 * scale),
    new THREE.Vector2(0.095 * scale, -0.285 * scale),
    new THREE.Vector2(0.088 * scale, -0.18 * scale),
    new THREE.Vector2(0.054 * scale, -0.04 * scale),
    new THREE.Vector2(0.036 * scale, 0.0),
  ];
  const skirt = new THREE.Mesh(track(new THREE.LatheGeometry(skirtPts, 16)), mat);
  g.add(skirt);

  // Soft vertical corded bumps around skirt so it reads like chunky wool yarn!
  const ribGeo = track(new THREE.CapsuleGeometry(0.017 * scale, 0.21 * scale, 5, 8));
  const ribCount = 7;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, mat);
    rib.position.set(Math.cos(a) * 0.068 * scale, -0.175 * scale, Math.sin(a) * 0.068 * scale);
    rib.rotation.z = -Math.cos(a) * 0.14;
    rib.rotation.x = Math.sin(a) * 0.14;
    g.add(rib);
  }

  return g;
}

/**
 * Builds an adorable chunky rounded matte-clay & vinyl toy Pressure Washer Gun:
 *  - Plump bulbous mint-teal body with generous smooth bevels
 *  - Sunny pastel-yellow rounded side pad plates, trigger guard & squeeze trigger
 *  - Chubby matte-brass quick-connect barrel & fluted nozzle tip
 *  - Dynamic color-coded quick-tip ring (sky-ice for Foam vs coral-red for Rinse)
 *  - Cute round brass-bezel toy dial gauge on the camera-facing side
 *  - Bouncy spring-coiled sky-blue flexible supply hose
 */
export function buildArtisanWasherGun(
  bag: ModelAssetBag,
  isSoftwareGl: boolean
): WasherGunBuild {
  const anchor = new THREE.Group();
  anchor.position.set(1.18, 0.48, 3.65);

  const pivot = new THREE.Group();
  anchor.add(pivot);

  const body = new THREE.Group();
  pivot.add(body);

  const gaugeCanvas = createPressureGaugeCanvas(256);
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  bag.textures.push(gaugeTex);

  // Soft matte clay / satin vinyl toy PBR materials
  const mintBodyMat = new THREE.MeshPhysicalMaterial({
    color: '#56b4a6',
    roughness: 0.44,
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
  });
  const yellowToyMat = new THREE.MeshPhysicalMaterial({
    color: '#f6c84e',
    roughness: 0.40,
    metalness: 0.04,
    clearcoat: 0.26,
    clearcoatRoughness: 0.34,
  });
  const creamCapMat = new THREE.MeshStandardMaterial({
    color: '#fff4df',
    roughness: 0.52,
    metalness: 0.02,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e5b858',
    roughness: 0.30,
    metalness: 0.78,
  });
  const coralRingMat = new THREE.MeshStandardMaterial({
    color: '#ff7362',
    roughness: 0.36,
    metalness: 0.12,
    emissive: '#4d140e',
    emissiveIntensity: 0.35,
  });
  const hoseBlueMat = new THREE.MeshPhysicalMaterial({
    color: '#5fa8e0',
    roughness: 0.44,
    metalness: 0.06,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
  });
  const gaugeFaceMat = new THREE.MeshBasicMaterial({ map: gaugeTex });

  bag.materials.push(
    mintBodyMat,
    yellowToyMat,
    creamCapMat,
    brassMat,
    coralRingMat,
    hoseBlueMat,
    gaugeFaceMat
  );

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    bag.geometries.push(g);
    return g;
  };

  // Plump bulbous toy receiver shell (extruded in X-Y plane, rotated so +Z points forward)
  const shellShape = new THREE.Shape();
  shellShape.moveTo(-0.24, -0.04);
  shellShape.quadraticCurveTo(-0.28, 0.16, -0.06, 0.19);
  shellShape.quadraticCurveTo(0.16, 0.20, 0.28, 0.11);
  shellShape.quadraticCurveTo(0.32, 0.04, 0.28, -0.08);
  shellShape.quadraticCurveTo(0.16, -0.14, -0.06, -0.13);
  shellShape.quadraticCurveTo(-0.22, -0.12, -0.24, -0.04);
  shellShape.closePath();

  const shellGeo = track(
    new THREE.ExtrudeGeometry(shellShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.048,
      bevelSegments: 5,
    })
  );
  shellGeo.translate(0, 0, -0.08);
  shellGeo.rotateY(-Math.PI * 0.5);
  const shell = new THREE.Mesh(shellGeo, mintBodyMat);
  shell.castShadow = !isSoftwareGl;
  shell.receiveShadow = true;
  body.add(shell);

  // Cute rounded sunny-yellow decorative side pads on both flanks!
  const padGeo = track(new THREE.CapsuleGeometry(0.056, 0.15, 6, 12));
  padGeo.rotateX(Math.PI * 0.5);
  padGeo.scale(0.55, 1.0, 1.0);
  for (const sx of [-0.142, 0.142]) {
    const pad = new THREE.Mesh(padGeo, yellowToyMat);
    pad.position.set(sx, 0.035, 0.01);
    body.add(pad);
  }

  // Cute rounded cream rear knob cap
  const rearCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 16, 14)), creamCapMat);
  rearCap.scale.set(0.95, 0.9, 0.65);
  rearCap.position.set(0, 0.03, -0.295);
  body.add(rearCap);

  // Chubby rounded pistol handle (slightly tilted capsule + bottom cream ferrule!)
  const gripGeo = track(new THREE.CapsuleGeometry(0.072, 0.28, 8, 16));
  const grip = new THREE.Mesh(gripGeo, mintBodyMat);
  grip.position.set(0, -0.25, -0.105);
  grip.rotation.x = 0.24;
  grip.scale.set(0.92, 1.0, 1.15);
  grip.castShadow = !isSoftwareGl;
  body.add(grip);

  const pommelGeo = track(new THREE.CylinderGeometry(0.068, 0.058, 0.075, 18));
  const pommel = new THREE.Mesh(pommelGeo, brassMat);
  pommel.position.set(0, -0.43, -0.148);
  pommel.rotation.x = 0.24;
  body.add(pommel);

  // Playful thick curved yellow trigger guard loop
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.10, 0.14),
    new THREE.Vector3(0, -0.26, 0.115),
    new THREE.Vector3(0, -0.34, -0.02),
    new THREE.Vector3(0, -0.27, -0.075),
  ]);
  const guardGeo = track(new THREE.TubeGeometry(guardCurve, 16, 0.028, 10, false));
  const guard = new THREE.Mesh(guardGeo, yellowToyMat);
  body.add(guard);

  // Cute rounded yellow squeeze trigger
  const trigGeo = track(new THREE.CapsuleGeometry(0.026, 0.10, 6, 10));
  const trigger = new THREE.Mesh(trigGeo, yellowToyMat);
  trigger.position.set(0, -0.16, 0.055);
  trigger.rotation.x = -0.20;
  body.add(trigger);

  // Chubby lathed matte-brass quick-connect toy nozzle assembly (shorter & cuter silhouette!)
  const nozzlePts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.110, 0.0),
    new THREE.Vector2(0.114, 0.05),
    new THREE.Vector2(0.095, 0.09),
    new THREE.Vector2(0.106, 0.145),
    new THREE.Vector2(0.088, 0.195),
    new THREE.Vector2(0.058, 0.23),
    new THREE.Vector2(0.068, 0.30),
    new THREE.Vector2(0.048, 0.42),
    new THREE.Vector2(0.064, 0.46),
    new THREE.Vector2(0.056, 0.56),
    new THREE.Vector2(0.032, 0.62),
  ];
  const nozzleGeo = track(new THREE.LatheGeometry(nozzlePts, 24));
  nozzleGeo.rotateX(Math.PI * 0.5);
  const nozzle = new THREE.Mesh(nozzleGeo, brassMat);
  nozzle.position.set(0, 0.03, 0.285);
  nozzle.castShadow = !isSoftwareGl;
  body.add(nozzle);

  // Cute chubby color-coded nozzle indicator ring (switches ice-cyan Foam vs coral-red Rinse!)
  const tipRingGeo = track(new THREE.TorusGeometry(0.062, 0.017, 12, 24));
  const tipRing = new THREE.Mesh(tipRingGeo, coralRingMat);
  tipRing.position.set(0, 0.03, 0.78);
  body.add(tipRing);

  // Cute plump brass pressure dial mounted on camera-facing (+X) flank
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(0.145, 0.115, 0.09);
  gaugeGroup.rotation.z = -0.10;
  gaugeGroup.rotation.y = -0.34;
  body.add(gaugeGroup);

  const gaugeBezelGeo = track(new THREE.CylinderGeometry(0.072, 0.076, 0.048, 22));
  gaugeBezelGeo.rotateZ(Math.PI * 0.5);
  gaugeGroup.add(new THREE.Mesh(gaugeBezelGeo, brassMat));

  const gaugeFaceGeo = track(new THREE.CircleGeometry(0.057, 22));
  gaugeFaceGeo.rotateY(Math.PI * 0.5);
  const gaugeFace = new THREE.Mesh(gaugeFaceGeo, gaugeFaceMat);
  gaugeFace.position.set(0.025, 0, 0);
  gaugeGroup.add(gaugeFace);

  // Bouncy coiled sky-blue toy hose spiraling joyfully down off frame!
  const coilPts: THREE.Vector3[] = [];
  coilPts.push(new THREE.Vector3(0, -0.45, -0.155));
  coilPts.push(new THREE.Vector3(0.04, -0.66, -0.14));
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const angle = t * Math.PI * 3.8;
    const x = 0.08 + t * 1.15 + Math.cos(angle) * 0.155;
    const y = -0.82 - t * 1.02 + Math.sin(angle) * 0.085;
    const z = 0.02 + t * 0.65 + Math.sin(angle) * 0.155;
    coilPts.push(new THREE.Vector3(x, y, z));
  }
  const hoseCurve = new THREE.CatmullRomCurve3(coilPts);
  const hoseGeo = track(new THREE.TubeGeometry(hoseCurve, 72, 0.032, 10, false));
  const hose = new THREE.Mesh(hoseGeo, hoseBlueMat);
  body.add(hose);

  // Exact world-aim nozzle origin anchor
  const nozzleTip = new THREE.Object3D();
  nozzleTip.position.set(0, 0.03, 0.91);
  body.add(nozzleTip);

  return { anchor, pivot, body, trigger, nozzleTip, tipRingMat: coralRingMat };
}

/**
 * Builds an adorable chunky rounded matte-clay beechwood rug display rack:
 *  - Thick softly beveled light honey beechwood side pillars & pillowy curved feet
 *  - Scalloped arched top beam with 5 oversized turned wooden hanging pegs
 *  - Chunky braided decorative clay wool tassel bundles hanging on both ends
 *  - Thick braided cream wool rope border hugging the carpet perimeter
 *  - Soft cream yarn hanging loops (fade smoothly when scanning residual dirt!)
 */
export function buildArtisanRugFrame(
  bag: ModelAssetBag,
  rugWidth: number,
  rugHeight: number,
  rugCenterY: number,
  isSoftwareGl: boolean
): THREE.Group {
  const frameGroup = new THREE.Group();

  const woodCanvas = createWoodTextureCanvas(512, 512);
  const woodTex = new THREE.CanvasTexture(woodCanvas);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = THREE.RepeatWrapping;
  woodTex.wrapT = THREE.RepeatWrapping;

  const woodBumpCanvas = createWoodBumpCanvas(256);
  const woodBumpTex = new THREE.CanvasTexture(woodBumpCanvas);
  woodBumpTex.wrapS = THREE.RepeatWrapping;
  woodBumpTex.wrapT = THREE.RepeatWrapping;
  bag.textures.push(woodTex, woodBumpTex);

  const beechMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.010,
    color: '#e8c499',
    roughness: 0.62,
    metalness: 0.02,
  });
  const warmOakMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.008,
    color: '#c89462',
    roughness: 0.68,
    metalness: 0.02,
  });
  const coralYarnMat = new THREE.MeshStandardMaterial({
    color: '#ec7c6e',
    roughness: 0.88,
    metalness: 0.0,
  });
  const mintYarnMat = new THREE.MeshStandardMaterial({
    color: '#76b5a8',
    roughness: 0.88,
    metalness: 0.0,
  });
  const mustardYarnMat = new THREE.MeshStandardMaterial({
    color: '#e6b84e',
    roughness: 0.88,
    metalness: 0.0,
  });
  const creamRopeMat = new THREE.MeshStandardMaterial({
    color: '#f2e4cc',
    roughness: 0.90,
    metalness: 0.0,
    transparent: true,
    opacity: 1.0,
  });

  bag.materials.push(beechMat, warmOakMat, coralYarnMat, mintYarnMat, mustardYarnMat, creamRopeMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    bag.geometries.push(g);
    return g;
  };

  const frameW = rugWidth + 0.44;
  const floorY = -0.58;
  const postTopY = rugCenterY + rugHeight * 0.5 + 0.14;
  const postHeight = postTopY - floorY;

  // Rounded chubby rectangular column cross-section
  const r = 0.075;
  const hw = 0.145;
  const colShape = new THREE.Shape();
  colShape.moveTo(-hw + r, -hw);
  colShape.lineTo(hw - r, -hw);
  colShape.quadraticCurveTo(hw, -hw, hw, -hw + r);
  colShape.lineTo(hw, hw - r);
  colShape.quadraticCurveTo(hw, hw, hw - r, hw);
  colShape.lineTo(-hw + r, hw);
  colShape.quadraticCurveTo(-hw, hw, -hw, hw - r);
  colShape.lineTo(-hw, -hw + r);
  colShape.quadraticCurveTo(-hw, -hw, -hw + r, -hw);
  colShape.closePath();

  const postGeo = track(
    new THREE.ExtrudeGeometry(colShape, {
      depth: postHeight,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 3,
    })
  );
  postGeo.rotateX(-Math.PI * 0.5);

  // Cute pillowy rounded curved toy pedestal foot
  const footShape = new THREE.Shape();
  footShape.moveTo(-0.56, 0);
  footShape.lineTo(0.56, 0);
  footShape.quadraticCurveTo(0.58, 0.24, 0.34, 0.28);
  footShape.lineTo(-0.34, 0.28);
  footShape.quadraticCurveTo(-0.58, 0.24, -0.56, 0);
  footShape.closePath();
  const footGeo = track(
    new THREE.ExtrudeGeometry(footShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.036,
      bevelSize: 0.03,
      bevelSegments: 4,
    })
  );
  footGeo.translate(0, 0, -0.14);
  footGeo.rotateY(Math.PI * 0.5);

  for (const side of [-1, 1]) {
    const px = side * (frameW * 0.5);
    const post = new THREE.Mesh(postGeo, beechMat);
    post.position.set(px, floorY, -0.05);
    post.castShadow = !isSoftwareGl;
    post.receiveShadow = true;
    frameGroup.add(post);

    const foot = new THREE.Mesh(footGeo, beechMat);
    foot.position.set(px, floorY, -0.05);
    foot.castShadow = !isSoftwareGl;
    foot.receiveShadow = true;
    frameGroup.add(foot);
  }

  // Playful scalloped arched beechwood top cross-beam!
  const beamW = frameW + 0.56;
  const bh = beamW * 0.5;
  const beamShape = new THREE.Shape();
  beamShape.moveTo(-bh, -0.14);
  beamShape.lineTo(bh, -0.14);
  beamShape.quadraticCurveTo(bh + 0.14, 0.06, bh - 0.16, 0.24);
  beamShape.quadraticCurveTo(bh * 0.55, 0.34, bh * 0.36, 0.22);
  beamShape.quadraticCurveTo(0, 0.48, -bh * 0.36, 0.22);
  beamShape.quadraticCurveTo(-bh * 0.55, 0.34, -bh + 0.16, 0.24);
  beamShape.quadraticCurveTo(-bh - 0.14, 0.06, -bh, -0.14);
  beamShape.closePath();

  const beamGeo = track(
    new THREE.ExtrudeGeometry(beamShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 4,
    })
  );
  beamGeo.translate(0, 0, -0.12);
  const topBeam = new THREE.Mesh(beamGeo, beechMat);
  topBeam.position.set(0, postTopY + 0.12, -0.03);
  topBeam.castShadow = !isSoftwareGl;
  topBeam.receiveShadow = true;
  frameGroup.add(topBeam);

  // Cute lower rounded crossbar recessed behind bottom yarn tassels so tassels hang completely clear
  const botGeo = track(new THREE.CapsuleGeometry(0.088, frameW - 0.08, 8, 16));
  botGeo.rotateZ(Math.PI * 0.5);
  const botBar = new THREE.Mesh(botGeo, warmOakMat);
  botBar.position.set(0, rugCenterY - rugHeight * 0.5 - 0.16, -0.15);
  frameGroup.add(botBar);

  // 5 oversized cute rounded wooden hanging pegs across the arched top beam!
  const pegPts = [
    new THREE.Vector2(0.065, 0.0),
    new THREE.Vector2(0.068, 0.11),
    new THREE.Vector2(0.105, 0.175),
    new THREE.Vector2(0.102, 0.225),
    new THREE.Vector2(0.055, 0.26),
    new THREE.Vector2(0.001, 0.27),
  ];
  const pegGeo = track(new THREE.LatheGeometry(pegPts, 18));
  pegGeo.rotateX(Math.PI * 0.5);
  const pegXs = [-1.42, -0.71, 0.0, 0.71, 1.42];
  for (const px of pegXs) {
    const peg = new THREE.Mesh(pegGeo, warmOakMat);
    peg.position.set(px, postTopY + 0.12, 0.11);
    peg.castShadow = !isSoftwareGl;
    frameGroup.add(peg);
  }

  // Adorable chunky hanging clay wool tassels flanking the left & right wooden pegs!
  const sideGarlands: Array<{ x: number; side: number; mats: THREE.Material[] }> = [
    { x: -1.42, side: -1, mats: [coralYarnMat, mintYarnMat, mustardYarnMat] },
    { x: 1.42, side: 1, mats: [mustardYarnMat, mintYarnMat, coralYarnMat] },
  ];
  for (const g of sideGarlands) {
    // Soft yarn loop wrapping cleanly over the wooden peg
    const loopGeo = track(new THREE.TorusGeometry(0.095, 0.028, 10, 18));
    const loop = new THREE.Mesh(loopGeo, g.mats[0]);
    loop.position.set(g.x, postTopY + 0.12, 0.20);
    loop.rotation.y = Math.PI * 0.5;
    frameGroup.add(loop);

    const dropGeo = track(new THREE.CapsuleGeometry(0.026, 0.34, 6, 10));
    const dropA = new THREE.Mesh(dropGeo, g.mats[0]);
    dropA.position.set(g.x + g.side * 0.14, postTopY - 0.10, 0.21);
    dropA.rotation.z = g.side * 0.12;
    frameGroup.add(dropA);

    const tA = buildChunkyClayTassel(track, g.mats[0], g.mats[2], 1.15);
    tA.position.set(g.x + g.side * 0.17, postTopY - 0.26, 0.22);
    tA.rotation.z = g.side * 0.06;
    frameGroup.add(tA);

    const tB = buildChunkyClayTassel(track, g.mats[1], g.mats[0], 1.25);
    tB.position.set(g.x + g.side * 0.02, postTopY - 0.36, 0.25);
    frameGroup.add(tB);

    const tC = buildChunkyClayTassel(track, g.mats[2], g.mats[1], 1.0);
    tC.position.set(g.x + g.side * 0.03, postTopY - 0.66, 0.26);
    frameGroup.add(tC);
  }

  // Soft cream braided border cord frame hugging the rug perimeter (subtle beaded rope)
  const beadGeo = track(new THREE.SphereGeometry(0.048, 10, 8));
  beadGeo.scale(1.15, 0.85, 0.9);
  const topBotCount = 34;
  const sideCount = 46;
  const totalBeads = (topBotCount + sideCount) * 2;
  const ropeMesh = new THREE.InstancedMesh(beadGeo, warmOakMat, totalBeads);
  const dummy = new THREE.Object3D();
  let bi = 0;

  for (let i = 0; i < topBotCount; i++) {
    const f = i / (topBotCount - 1);
    const x = (f - 0.5) * (rugWidth + 0.04);
    for (const s of [-1, 1]) {
      dummy.position.set(x, rugCenterY + s * (rugHeight * 0.5 + 0.015), 0.018);
      dummy.rotation.set(0, 0, s > 0 ? 0.35 : -0.35);
      dummy.scale.set(1.0, 1.0, 0.85);
      dummy.updateMatrix();
      ropeMesh.setMatrixAt(bi++, dummy.matrix);
    }
  }
  for (let i = 0; i < sideCount; i++) {
    const f = i / (sideCount - 1);
    const y = rugCenterY + (f - 0.5) * (rugHeight + 0.04);
    for (const s of [-1, 1]) {
      dummy.position.set(s * (rugWidth * 0.5 + 0.02), y, 0.018);
      dummy.rotation.set(0, 0, Math.PI * 0.5 + (s > 0 ? 0.35 : -0.35));
      dummy.scale.set(1.0, 1.0, 0.85);
      dummy.updateMatrix();
      ropeMesh.setMatrixAt(bi++, dummy.matrix);
    }
  }
  ropeMesh.instanceMatrix.needsUpdate = true;
  frameGroup.add(ropeMesh);

  // Cute top cream yarn tie loops (fade gently during residual scan!)
  frameGroup.userData.strapMat = creamRopeMat;
  for (const lx of [-0.71, 0.0, 0.71]) {
    const loop = new THREE.Mesh(track(new THREE.TorusGeometry(0.068, 0.022, 8, 14)), creamRopeMat);
    loop.position.set(lx, postTopY - 0.06, 0.08);
    loop.scale.set(1.0, 1.35, 0.85);
    frameGroup.add(loop);
  }

  return frameGroup;
}

/**
 * Adds cozy miniature blind-box studio background props:
 *  - Warm rounded cream-sage dado baseboard trim
 *  - Toy wooden wall shelves holding blurry cute clay houses & block toys
 *  - Adorable rounded pastel-mint & cream toy wash bucket with puffy bubbles on left floor
 */
export function buildStageProps(
  scene: THREE.Scene,
  bag: ModelAssetBag,
  isSoftwareGl: boolean
): void {
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    bag.geometries.push(g);
    return g;
  };

  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: '#e8d7c0',
    roughness: 0.72,
    metalness: 0.0,
  });
  const sageDadoMat = new THREE.MeshStandardMaterial({
    color: '#c7ac8f',
    roughness: 0.78,
    metalness: 0.0,
  });
  const shelfWoodMat = new THREE.MeshStandardMaterial({
    color: '#c89865',
    roughness: 0.68,
    metalness: 0.0,
  });
  const coralToyMat = new THREE.MeshStandardMaterial({
    color: '#e57a6b',
    roughness: 0.62,
    metalness: 0.0,
  });
  const mintBucketMat = new THREE.MeshPhysicalMaterial({
    color: '#78bbae',
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.34,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#8bc8ea',
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.86,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: '#fffdf8',
    roughness: 0.62,
    metalness: 0.0,
  });
  const yellowBrushMat = new THREE.MeshStandardMaterial({
    color: '#f5cb62',
    roughness: 0.50,
    metalness: 0.02,
  });
  bag.materials.push(
    creamTrimMat,
    sageDadoMat,
    shelfWoodMat,
    coralToyMat,
    mintBucketMat,
    waterMat,
    foamMat,
    yellowBrushMat
  );

  // Soft pastel rear baseboard separating peach-sage diorama walls from floor
  const baseGeo = track(new THREE.BoxGeometry(24, 0.32, 0.24));
  const baseboard = new THREE.Mesh(baseGeo, sageDadoMat);
  baseboard.position.set(0, -0.44, -5.85);
  scene.add(baseboard);

  const trimGeo = track(new THREE.CapsuleGeometry(0.055, 22, 6, 10));
  trimGeo.rotateZ(Math.PI * 0.5);
  const trim = new THREE.Mesh(trimGeo, creamTrimMat);
  trim.position.set(0, -0.26, -5.78);
  scene.add(trim);

  // Cozy blurry clay wall shelves & tiny miniature toy houses on background walls
  const shelfGeo = track(new THREE.BoxGeometry(2.2, 0.14, 0.48));
  const houseBodyGeo = track(new THREE.BoxGeometry(0.46, 0.42, 0.38));
  const roofGeo = track(new THREE.ConeGeometry(0.38, 0.32, 4));
  roofGeo.rotateY(Math.PI * 0.25);

  const shelves = [
    { x: -3.9, y: 3.1, z: -5.4 },
    { x: 3.9, y: 3.6, z: -5.4 },
  ];
  for (const s of shelves) {
    const sh = new THREE.Mesh(shelfGeo, shelfWoodMat);
    sh.position.set(s.x, s.y, s.z);
    scene.add(sh);

    const house = new THREE.Mesh(houseBodyGeo, creamTrimMat);
    house.position.set(s.x - 0.38, s.y + 0.28, s.z);
    scene.add(house);

    const roof = new THREE.Mesh(roofGeo, coralToyMat);
    roof.position.set(s.x - 0.38, s.y + 0.64, s.z);
    scene.add(roof);

    const block = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 14)),
      mintBucketMat
    );
    block.position.set(s.x + 0.45, s.y + 0.24, s.z);
    scene.add(block);
  }

  // Adorable rounded pastel-mint & cream toy wash bucket tucked on left floor edge
  const bucketGroup = new THREE.Group();
  bucketGroup.position.set(-2.78, -0.58, -0.75);
  bucketGroup.rotation.y = 0.48;
  scene.add(bucketGroup);

  const bPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.27, 0.04),
    new THREE.Vector2(0.32, 0.43),
    new THREE.Vector2(0.355, 0.48),
    new THREE.Vector2(0.325, 0.52),
    new THREE.Vector2(0.295, 0.45),
    new THREE.Vector2(0.23, 0.05),
    new THREE.Vector2(0.001, 0.05),
  ];
  const bucketGeo = track(new THREE.LatheGeometry(bPts, 26));
  const bucket = new THREE.Mesh(bucketGeo, mintBucketMat);
  bucket.castShadow = !isSoftwareGl;
  bucket.receiveShadow = true;
  bucketGroup.add(bucket);

  // Plump cream rolled rim torus & curved handle
  const rimGeo = track(new THREE.TorusGeometry(0.325, 0.028, 10, 26));
  rimGeo.rotateX(Math.PI * 0.5);
  const rim = new THREE.Mesh(rimGeo, creamTrimMat);
  rim.position.set(0, 0.495, 0);
  bucketGroup.add(rim);

  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.33, 0.46, 0.0),
    new THREE.Vector3(-0.28, 0.34, 0.24),
    new THREE.Vector3(0.0, 0.27, 0.34),
    new THREE.Vector3(0.28, 0.34, 0.24),
    new THREE.Vector3(0.33, 0.46, 0.0),
  ]);
  const bail = new THREE.Mesh(track(new THREE.TubeGeometry(bailCurve, 22, 0.018, 8, false)), creamTrimMat);
  bucketGroup.add(bail);

  // Sky-blue glossy soapy water + adorable chunky round white soap bubbles!
  const waterGeo = track(new THREE.CircleGeometry(0.292, 24));
  waterGeo.rotateX(-Math.PI * 0.5);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(0, 0.405, 0);
  bucketGroup.add(water);

  const bubbles = [
    [0.08, 0.06, 0.072],
    [-0.10, 0.04, 0.064],
    [-0.03, -0.10, 0.058],
    [0.12, -0.07, 0.048],
    [0.0, 0.14, 0.052],
  ];
  for (const [bx, bz, br] of bubbles) {
    const b = new THREE.Mesh(track(new THREE.SphereGeometry(br, 12, 10)), foamMat);
    b.position.set(bx, 0.425, bz);
    bucketGroup.add(b);
  }

  // Cute chunky sunny-yellow wooden brush handle dipping into the bubbles
  const handleGeo = track(new THREE.CapsuleGeometry(0.030, 0.54, 8, 12));
  const brush = new THREE.Mesh(handleGeo, yellowBrushMat);
  brush.position.set(0.09, 0.50, -0.02);
  brush.rotation.z = -0.34;
  bucketGroup.add(brush);
}

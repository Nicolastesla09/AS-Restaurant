import * as THREE from 'three';

export type InteractiveTarget = 'sign' | 'claypot' | 'ticket001' | 'mailbox';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createShopSignTexture(): THREE.CanvasTexture {
  return createCanvasTexture(512, 144, (ctx, w, h) => {
    ctx.fillStyle = '#241916';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#F4A261';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#FFFDF9';
    ctx.font = '700 62px Fraunces, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AS restaurant', w / 2, h / 2 + 2);
  });
}

export function createOpenClosedTexture(isOpen: boolean): THREE.CanvasTexture {
  return createCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = isOpen ? '#2F5E45' : '#4A3A35';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFDF9';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#FFFDF9';
    ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isOpen ? 'OPEN' : 'CLOSED', w / 2, h / 2 + 2);
  });
}

export function createChalkboardTexture(): THREE.CanvasTexture {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#22312B';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6E4735';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FAF5EE';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('BÁNH MÌ', w / 2, 68);

    ctx.fillStyle = '#F4A261';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('CƠM NIÊU', w / 2, 124);

    ctx.fillStyle = '#A8D5BA';
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('BÚN • CÀ PHÊ', w / 2, 180);
  });
}

export function createTicket001Texture(): THREE.CanvasTexture {
  return createCanvasTexture(192, 224, (ctx, w, h) => {
    ctx.fillStyle = '#FFFDF6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C24522';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#C24522';
    ctx.textAlign = 'center';
    ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('ĐƠN #001', w / 2, 56);

    ctx.fillStyle = '#241916';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('CƠM NIÊU', w / 2, 114);
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Cháy giòn ★', w / 2, 152);
  });
}

export function createQrStandTexture(): THREE.CanvasTexture {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#C24522';
    ctx.fillRect(0, 0, w, 46);

    ctx.fillStyle = '#FFFDF9';
    ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCAN TO ORDER', w / 2, 24);

    // Stylized QR matrix
    ctx.fillStyle = '#241916';
    const cell = 14;
    const startX = 44;
    const startY = 68;
    const pattern = [
      '11110101111',
      '10010011001',
      '10110101011',
      '11110111111',
      '00001010000',
      '10111011010',
      '01100100110',
      '11110101011',
      '10010011101',
      '10110100111',
      '11110110101',
    ];
    pattern.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '1') {
          ctx.fillRect(startX + c * cell, startY + r * cell, cell - 2, cell - 2);
        }
      }
    });
  });
}

export function createBrbCounterSignTexture(): THREE.CanvasTexture {
  return createCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C24522';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#C24522';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('BRB • QR', w / 2, h / 2);
  });
}

function tagInteractive(obj: THREE.Object3D, target: InteractiveTarget) {
  obj.userData.interactive = target;
  obj.traverse((child) => {
    child.userData.interactive = target;
  });
}

export function buildDesertDioramaBase(): THREE.Group {
  const group = new THREE.Group();

  // Layered earth cross-section slab
  const earthMat = new THREE.MeshStandardMaterial({ color: '#9E5B40', roughness: 0.92 });
  const earthBase = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.45, 9.0), earthMat);
  earthBase.position.set(0, -0.26, 0.35);
  earthBase.receiveShadow = true;
  group.add(earthBase);

  // Warm Sonoran sand top
  const sandMat = new THREE.MeshStandardMaterial({ color: '#E8CCA8', roughness: 0.9 });
  const sandTop = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.08, 9.0), sandMat);
  sandTop.position.set(0, -0.02, 0.35);
  sandTop.receiveShadow = true;
  group.add(sandTop);

  // Subtle desert tile grid lines via inlaid terracotta walkway + patio deck
  const walkwayMat = new THREE.MeshStandardMaterial({ color: '#C97856', roughness: 0.85 });
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 4; gz++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.03, 0.94), walkwayMat);
      tile.position.set(gx, 0.02, gz);
      tile.receiveShadow = true;
      group.add(tile);
    }
  }
  for (const gx of [-2, 2]) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.03, 0.94), walkwayMat);
    tile.position.set(gx, 0.02, 0);
    tile.receiveShadow = true;
    group.add(tile);
  }

  // Timber patio deck
  const patioMat = new THREE.MeshStandardMaterial({ color: '#D3A679', roughness: 0.82 });
  const patio = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 2.8), patioMat);
  patio.position.set(2.2, 0.025, 1.9);
  patio.receiveShadow = true;
  group.add(patio);

  // Distant sculpted Sonoran mesas along back rim
  const mesaMat = new THREE.MeshStandardMaterial({ color: '#B56D52', roughness: 0.95 });
  const mesaSpecs = [
    { x: -3.2, z: -3.6, rt: 0.65, rb: 1.15, h: 0.95 },
    { x: -0.6, z: -3.75, rt: 1.0, rb: 1.45, h: 1.2 },
    { x: 2.5, z: -3.6, rt: 0.75, rb: 1.25, h: 0.85 },
  ];
  mesaSpecs.forEach((m) => {
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(m.rt, m.rb, m.h, 7), mesaMat);
    mesa.position.set(m.x, m.h / 2 - 0.05, m.z);
    mesa.castShadow = true;
    mesa.receiveShadow = true;
    group.add(mesa);
  });

  // Desert rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: '#A9826C', roughness: 0.92, flatShading: true });
  const rocks = [
    { x: -3.4, z: -0.8, s: 0.28 },
    { x: 3.6, z: 0.35, s: 0.24 },
    { x: 3.7, z: -2.9, s: 0.32 },
  ];
  rocks.forEach((r) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 0), rockMat);
    rock.position.set(r.x, r.s * 0.45, r.z);
    rock.scale.set(1.2, 0.75, 1.0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  });

  return group;
}

export function buildSaguaroCactus(x: number, z: number, scale = 1): THREE.Group {
  const group = new THREE.Group();
  const cactusMat = new THREE.MeshStandardMaterial({ color: '#2F5E45', roughness: 0.78 });

  // Main trunk
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.14 * scale, 0.95 * scale, 6, 12), cactusMat);
  trunk.position.y = 0.6 * scale;
  trunk.castShadow = true;
  group.add(trunk);

  // Left arm
  const armLHoriz = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.22 * scale, 4, 8), cactusMat);
  armLHoriz.rotation.z = Math.PI / 2;
  armLHoriz.position.set(-0.18 * scale, 0.58 * scale, 0);
  armLHoriz.castShadow = true;
  group.add(armLHoriz);

  const armLVert = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.35 * scale, 4, 8), cactusMat);
  armLVert.position.set(-0.29 * scale, 0.78 * scale, 0);
  armLVert.castShadow = true;
  group.add(armLVert);

  // Right arm
  const armRHoriz = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.2 * scale, 4, 8), cactusMat);
  armRHoriz.rotation.z = Math.PI / 2;
  armRHoriz.position.set(0.17 * scale, 0.45 * scale, 0);
  armRHoriz.castShadow = true;
  group.add(armRHoriz);

  const armRVert = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * scale, 0.4 * scale, 4, 8), cactusMat);
  armRVert.position.set(0.27 * scale, 0.67 * scale, 0);
  armRVert.castShadow = true;
  group.add(armRVert);

  // Tiny saguaro blossom on top
  const bloom = new THREE.Mesh(
    new THREE.SphereGeometry(0.055 * scale, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.5 })
  );
  bloom.position.set(0, 1.18 * scale, 0);
  group.add(bloom);

  group.position.set(x, 0, z);
  return group;
}

export function buildPatioTable(x: number, z: number, umbrellaColor: string): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5C3A2B', roughness: 0.75 });
  const topMat = new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.6 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.56, 10), woodMat);
  post.position.y = 0.28;
  post.castShadow = true;
  group.add(post);

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20), topMat);
  tableTop.position.y = 0.57;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);

  // Stools
  const seatMat = new THREE.MeshStandardMaterial({ color: '#C98A5B', roughness: 0.7 });
  for (const dx of [-0.55, 0.55]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 8), woodMat);
    leg.position.set(dx, 0.17, 0.1);
    leg.castShadow = true;
    group.add(leg);

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.06, 14), seatMat);
    seat.position.set(dx, 0.36, 0.1);
    seat.castShadow = true;
    group.add(seat);
  }

  // Umbrella pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 8), woodMat);
  pole.position.y = 1.25;
  pole.castShadow = true;
  group.add(pole);

  // Umbrella canopy
  const canopyMat = new THREE.MeshStandardMaterial({
    color: umbrellaColor,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.36, 10, 1, true), canopyMat);
  canopy.position.y = 1.85;
  canopy.castShadow = true;
  group.add(canopy);

  // Cream top cap
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.13, 10),
    new THREE.MeshStandardMaterial({ color: '#FAF5EE', roughness: 0.7 })
  );
  cap.position.y = 1.98;
  group.add(cap);

  group.position.set(x, 0, z);
  return group;
}

export interface StorefrontRefs {
  group: THREE.Group;
  signGroup: THREE.Group;
  signMesh: THREE.Mesh;
  signOpenMat: THREE.MeshStandardMaterial;
  signClosedMat: THREE.MeshStandardMaterial;
  ovenWindowMat: THREE.MeshStandardMaterial;
  ovenLight: THREE.PointLight;
  claypotInteractiveGroup: THREE.Group;
  burnerGroups: THREE.Group[];
  pot1Lid: THREE.Group;
  steamOrigin: THREE.Vector3;
  ticket001Group: THREE.Group;
  lanternLights: THREE.PointLight[];
  lanternBulbMats: THREE.MeshStandardMaterial[];
  stringBulbMats: THREE.MeshStandardMaterial[];
  stringLight: THREE.PointLight;
  qrStandGroup: THREE.Group;
  qrHaloMat: THREE.MeshBasicMaterial;
  mailboxGroup: THREE.Group;
  mailboxHoverRing: THREE.Mesh;
  anhGroup: THREE.Group;
  anhArmL: THREE.Mesh;
  anhArmR: THREE.Mesh;
  brbCounterSign: THREE.Mesh;
}

export function buildStorefrontAndProps(): StorefrontRefs {
  const group = new THREE.Group();

  const plasterMat = new THREE.MeshStandardMaterial({ color: '#FAF0E2', roughness: 0.85 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#C24522', roughness: 0.75 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#5C3A2B', roughness: 0.72 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.7 });

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.25, 2.05, 0.16), plasterMat);
  backWall.position.set(-0.3, 1.02, -2.28);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Decorative shelf & jars on back wall
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.22), walnutMat);
  shelf.position.set(-0.3, 1.38, -2.1);
  shelf.castShadow = true;
  group.add(shelf);

  const jarColors = ['#2F5E45', '#F4A261', '#C24522', '#E8D5B7'];
  jarColors.forEach((col, i) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
    );
    jar.position.set(-1.0 + i * 0.35, 1.49, -2.1);
    jar.castShadow = true;
    group.add(jar);
  });

  // Front counter base
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.84, 0.72), terracottaMat);
  counterBase.position.set(-0.3, 0.42, -1.05);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  group.add(counterBase);

  // Countertop slab
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.08, 0.86), walnutMat);
  counterTop.position.set(-0.3, 0.87, -1.05);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  group.add(counterTop);

  // 4 Timber support posts
  const postGeo = new THREE.CylinderGeometry(0.05, 0.055, 2.25, 10);
  [
    [-1.85, -2.22],
    [1.25, -2.22],
    [-1.85, -0.82],
    [1.25, -0.82],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, walnutMat);
    post.position.set(px, 1.12, pz);
    post.castShadow = true;
    group.add(post);
  });

  // Striped sloped Awning Roof
  const awningGroup = new THREE.Group();
  const stripeCount = 7;
  const totalW = 3.45;
  const stripeW = totalW / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(stripeW, 0.08, 1.75),
      i % 2 === 0 ? terracottaMat : creamMat
    );
    stripe.position.set(-0.3 - totalW / 2 + stripeW * (i + 0.5), 0, 0);
    stripe.castShadow = true;
    awningGroup.add(stripe);
  }
  awningGroup.position.set(0, 2.24, -1.52);
  awningGroup.rotation.x = 0.16;
  group.add(awningGroup);

  // Framed 3D Signboard ("AS restaurant")
  const signFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.56, 0.1),
    new THREE.MeshStandardMaterial({ color: '#241916', roughness: 0.6 })
  );
  signFrame.position.set(-0.3, 2.48, -0.86);
  signFrame.castShadow = true;
  group.add(signFrame);

  const shopSignPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.04, 0.48),
    new THREE.MeshBasicMaterial({ map: createShopSignTexture() })
  );
  shopSignPlane.position.set(-0.3, 2.48, -0.805);
  group.add(shopSignPlane);

  // 3 Hanging Vietnamese Silk Lanterns
  const lanternLights: THREE.PointLight[] = [];
  const lanternBulbMats: THREE.MeshStandardMaterial[] = [];
  [-1.25, -0.3, 0.65].forEach((lx, idx) => {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6),
      walnutMat
    );
    cord.position.set(lx, 1.98, -0.84);
    group.add(cord);

    const mat = new THREE.MeshStandardMaterial({
      color: idx === 1 ? '#D95D39' : '#FFD166',
      emissive: new THREE.Color('#FFAA33'),
      emissiveIntensity: 0,
      roughness: 0.45,
    });
    lanternBulbMats.push(mat);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), mat);
    lantern.scale.set(1, 1.22, 1);
    lantern.position.set(lx, 1.82, -0.84);
    lantern.castShadow = true;
    group.add(lantern);

    const pLight = new THREE.PointLight('#FFB347', 0, 4.5, 1.6);
    pLight.position.set(lx, 1.78, -0.78);
    group.add(pLight);
    lanternLights.push(pLight);
  });

  // Hanging Interactive CLOSED / OPEN Sign
  const signGroup = new THREE.Group();
  const signOpenMat = new THREE.MeshStandardMaterial({
    map: createOpenClosedTexture(true),
    roughness: 0.5,
  });
  const signClosedMat = new THREE.MeshStandardMaterial({
    map: createOpenClosedTexture(false),
    roughness: 0.5,
  });
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.28, 0.05),
    signClosedMat
  );
  signMesh.castShadow = true;
  signGroup.add(signMesh);
  signGroup.position.set(1.38, 1.52, -0.76);
  signGroup.rotation.y = -0.18;
  tagInteractive(signGroup, 'sign');
  group.add(signGroup);

  // Bread Toaster / Oven (left counter)
  const ovenBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.34, 0.38),
    new THREE.MeshStandardMaterial({ color: '#4A3F3B', roughness: 0.6, metalness: 0.2 })
  );
  ovenBody.position.set(-1.35, 1.08, -1.06);
  ovenBody.castShadow = true;
  group.add(ovenBody);

  const ovenWindowMat = new THREE.MeshStandardMaterial({
    color: '#2B211E',
    emissive: new THREE.Color('#FF8C1A'),
    emissiveIntensity: 0,
    roughness: 0.3,
  });
  const ovenWindow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.03), ovenWindowMat);
  ovenWindow.position.set(-1.35, 1.08, -0.865);
  group.add(ovenWindow);

  const ovenLight = new THREE.PointLight('#FF922B', 0, 2.2, 1.8);
  ovenLight.position.set(-1.35, 1.12, -0.78);
  group.add(ovenLight);

  // Claypot Stove (right counter) supporting up to 4 burners
  const claypotInteractiveGroup = new THREE.Group();
  claypotInteractiveGroup.position.set(0.58, 0.91, -1.06);

  const stoveBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.1, 0.44),
    new THREE.MeshStandardMaterial({ color: '#3B302C', roughness: 0.7, metalness: 0.2 })
  );
  stoveBase.position.y = 0.05;
  stoveBase.castShadow = true;
  claypotInteractiveGroup.add(stoveBase);

  const burnerGroups: THREE.Group[] = [];
  const potMat = new THREE.MeshStandardMaterial({ color: '#9C4221', roughness: 0.65 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#B85A34', roughness: 0.6 });
  const riceMat = new THREE.MeshStandardMaterial({ color: '#FFF4DA', roughness: 0.8 });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#FF9F1C' });

  const pot1Lid = new THREE.Group();

  const burnerOffsets = [
    [-0.32, -0.1],
    [0.05, -0.1],
    [0.34, 0.08],
    [-0.14, 0.11],
  ];

  burnerOffsets.forEach(([bx, bz], idx) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0.11, bz);

    const flame = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.015, 6, 16), flameMat);
    flame.rotation.x = Math.PI / 2;
    bGroup.add(flame);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.11, 14), potMat);
    pot.position.y = 0.06;
    pot.castShadow = true;
    bGroup.add(pot);

    const rice = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 12), riceMat);
    rice.position.y = 0.11;
    bGroup.add(rice);

    if (idx === 0) {
      const lidDom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
      lidDom.scale.set(1, 0.55, 1);
      pot1Lid.add(lidDom);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), walnutMat);
      knob.position.y = 0.06;
      pot1Lid.add(knob);
      pot1Lid.position.y = 0.115;
      bGroup.add(pot1Lid);
    }

    claypotInteractiveGroup.add(bGroup);
    burnerGroups.push(bGroup);
  });

  tagInteractive(claypotInteractiveGroup, 'claypot');
  group.add(claypotInteractiveGroup);

  // Paper Ticket "Đơn đầu tiên · #001" resting cleanly on front counter
  const ticket001Group = new THREE.Group();
  const ticketMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.015, 0.28),
    new THREE.MeshStandardMaterial({ map: createTicket001Texture(), roughness: 0.7 })
  );
  ticketMesh.rotation.y = 0.15;
  ticket001Group.add(ticketMesh);
  ticket001Group.position.set(0.05, 0.925, -0.74);
  tagInteractive(ticket001Group, 'ticket001');
  group.add(ticket001Group);

  // Tabletop BRB Sign (left-center counter, separated from Ticket #001)
  const brbCounterSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.24, 0.05),
    new THREE.MeshStandardMaterial({ map: createBrbCounterSignTexture(), roughness: 0.5 })
  );
  brbCounterSign.position.set(-0.62, 1.03, -0.75);
  brbCounterSign.visible = false;
  group.add(brbCounterSign);

  // Menu Chalkboard A-Frame
  const boardGroup = new THREE.Group();
  const boardPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.68, 0.05),
    new THREE.MeshStandardMaterial({ map: createChalkboardTexture(), roughness: 0.75 })
  );
  boardPanel.position.y = 0.44;
  boardPanel.rotation.x = -0.14;
  boardPanel.castShadow = true;
  boardGroup.add(boardPanel);

  const boardBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.64, 0.04), walnutMat);
  boardBack.position.set(0, 0.43, -0.14);
  boardBack.rotation.x = 0.16;
  boardGroup.add(boardBack);
  boardGroup.position.set(-2.3, 0, -0.55);
  boardGroup.rotation.y = 0.35;
  group.add(boardGroup);

  // QR Self-Order Stand
  const qrStandGroup = new THREE.Group();
  const qrPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.78, 10), walnutMat);
  qrPost.position.y = 0.39;
  qrPost.castShadow = true;
  qrStandGroup.add(qrPost);

  const qrBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.05),
    new THREE.MeshStandardMaterial({ color: '#2F5E45', roughness: 0.65 })
  );
  qrBoard.position.y = 0.92;
  qrBoard.castShadow = true;
  qrStandGroup.add(qrBoard);

  const qrFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.38),
    new THREE.MeshBasicMaterial({ map: createQrStandTexture() })
  );
  qrFace.position.set(0, 0.92, 0.028);
  qrStandGroup.add(qrFace);

  const qrHaloMat = new THREE.MeshBasicMaterial({
    color: '#FFD166',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const qrHalo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 24), qrHaloMat);
  qrHalo.rotation.x = -Math.PI / 2;
  qrHalo.position.y = 0.03;
  qrStandGroup.add(qrHalo);

  qrStandGroup.position.set(1.85, 0, -0.2);
  qrStandGroup.rotation.y = -0.25;
  group.add(qrStandGroup);

  // Wooden Mailbox + Single Pink Carnation
  const mailboxGroup = new THREE.Group();
  const mailPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.09), walnutMat);
  mailPost.position.y = 0.31;
  mailPost.castShadow = true;
  mailboxGroup.add(mailPost);

  const mailWoodMat = new THREE.MeshStandardMaterial({ color: '#A86B46', roughness: 0.72 });
  const mailBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.24), mailWoodMat);
  mailBody.position.y = 0.68;
  mailBody.castShadow = true;
  mailboxGroup.add(mailBody);

  const mailRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.34, 12, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#8C5434', roughness: 0.72 })
  );
  mailRoof.rotation.z = Math.PI / 2;
  mailRoof.position.y = 0.78;
  mailRoof.castShadow = true;
  mailboxGroup.add(mailRoof);

  // Red flag
  const flagArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.22, 0.02),
    new THREE.MeshStandardMaterial({ color: '#241916' })
  );
  flagArm.position.set(0.18, 0.78, 0.08);
  mailboxGroup.add(flagArm);

  const flagHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.08, 0.12),
    new THREE.MeshStandardMaterial({ color: '#D63E3E', roughness: 0.5 })
  );
  flagHead.position.set(0.18, 0.86, 0.13);
  mailboxGroup.add(flagHead);

  // Single Pink Carnation in ceramic bud vase beside the mailbox
  const vase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.08, 0.18, 12),
    creamMat
  );
  vase.position.set(-0.34, 0.09, 0.06);
  vase.castShadow = true;
  mailboxGroup.add(vase);

  const stemMat = new THREE.MeshStandardMaterial({ color: '#2F5E45', roughness: 0.7 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.32, 8), stemMat);
  stem.position.set(-0.34, 0.32, 0.06);
  stem.rotation.z = -0.12;
  mailboxGroup.add(stem);

  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stemMat);
  leaf.scale.set(1.6, 0.35, 0.6);
  leaf.position.set(-0.38, 0.25, 0.06);
  leaf.rotation.z = 0.45;
  mailboxGroup.add(leaf);

  const petalOuterMat = new THREE.MeshStandardMaterial({ color: '#F48FB1', roughness: 0.55 });
  const petalInnerMat = new THREE.MeshStandardMaterial({ color: '#E06086', roughness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), petalOuterMat);
    petal.position.set(
      -0.31 + Math.cos(a) * 0.048,
      0.48 + Math.sin(a) * 0.015,
      0.06 + Math.sin(a) * 0.048
    );
    petal.castShadow = true;
    mailboxGroup.add(petal);
  }
  const coreBloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), petalInnerMat);
  coreBloom.position.set(-0.31, 0.5, 0.06);
  mailboxGroup.add(coreBloom);

  const mailboxHoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({
      color: '#FFD166',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  mailboxHoverRing.rotation.x = -Math.PI / 2;
  mailboxHoverRing.position.set(-0.12, 0.03, 0.03);
  mailboxGroup.add(mailboxHoverRing);

  mailboxGroup.position.set(2.35, 0, -2.05);
  tagInteractive(mailboxGroup, 'mailbox');
  group.add(mailboxGroup);

  // Patio String Lights Pole + Overhead Catenary Bulbs
  const patioPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 8), walnutMat);
  patioPole.position.set(3.25, 1.1, 1.0);
  patioPole.castShadow = true;
  group.add(patioPole);

  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(1.25, 2.15, -0.82),
    new THREE.Vector3(2.25, 1.88, 0.08),
    new THREE.Vector3(3.25, 2.15, 1.0)
  );
  const wireGeo = new THREE.TubeGeometry(curve, 16, 0.01, 6, false);
  const wire = new THREE.Mesh(wireGeo, new THREE.MeshBasicMaterial({ color: '#241916' }));
  group.add(wire);

  const stringBulbMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 1; i <= 5; i++) {
    const pt = curve.getPoint(i / 6);
    const bMat = new THREE.MeshStandardMaterial({
      color: '#B8AAA0',
      emissive: new THREE.Color('#FFD166'),
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    stringBulbMats.push(bMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), bMat);
    bulb.position.set(pt.x, pt.y - 0.05, pt.z);
    group.add(bulb);
  }
  const stringLight = new THREE.PointLight('#FFD166', 0, 5.5, 1.6);
  stringLight.position.set(2.25, 1.8, 0.15);
  group.add(stringLight);

  // Owner Anh 3D Figure behind counter
  const anhGroup = new THREE.Group();
  const blouseMat = new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.7 });
  const apronMat = new THREE.MeshStandardMaterial({ color: '#C24522', roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#F3C9A8', roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#241916', roughness: 0.8 });

  const anhTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.28, 6, 12), blouseMat);
  anhTorso.position.y = 0.68;
  anhTorso.castShadow = true;
  anhGroup.add(anhTorso);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.14), apronMat);
  apron.position.set(0, 0.62, 0.06);
  anhGroup.add(apron);

  const anhHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  anhHead.position.y = 1.04;
  anhHead.castShadow = true;
  anhGroup.add(anhHead);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.set(0, 1.06, -0.01);
  anhGroup.add(hairCap);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), hairMat);
  bun.position.set(0, 1.2, -0.07);
  anhGroup.add(bun);

  const armGeo = new THREE.CapsuleGeometry(0.04, 0.18, 4, 8);
  const anhArmL = new THREE.Mesh(armGeo, skinMat);
  anhArmL.position.set(-0.19, 0.74, 0.06);
  anhArmL.rotation.x = -0.45;
  anhGroup.add(anhArmL);

  const anhArmR = new THREE.Mesh(armGeo, skinMat);
  anhArmR.position.set(0.19, 0.74, 0.06);
  anhArmR.rotation.x = -0.45;
  anhGroup.add(anhArmR);

  anhGroup.position.set(-0.35, 0.2, -1.65);
  group.add(anhGroup);

  return {
    group,
    signGroup,
    signMesh,
    signOpenMat,
    signClosedMat,
    ovenWindowMat,
    ovenLight,
    claypotInteractiveGroup,
    burnerGroups,
    pot1Lid,
    steamOrigin: new THREE.Vector3(0.26, 1.24, -1.16),
    ticket001Group,
    lanternLights,
    lanternBulbMats,
    stringBulbMats,
    stringLight,
    qrStandGroup,
    qrHaloMat,
    mailboxGroup,
    mailboxHoverRing,
    anhGroup,
    anhArmL,
    anhArmR,
    brbCounterSign,
  };
}

export interface CustomerMeshRig {
  group: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  phoneProp: THREE.Mesh;
}

export function buildCustomerRig(params: {
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hasHat: boolean;
}): CustomerMeshRig {
  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: '#3B302C', roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: params.shirtColor, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: params.skinColor, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: params.hairColor, roughness: 0.8 });

  const legGeo = new THREE.CapsuleGeometry(0.042, 0.22, 4, 8);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.06, 0.16, 0);
  legL.castShadow = true;
  group.add(legL);

  const legR = new THREE.Mesh(legGeo, legMat);
  legR.position.set(0.06, 0.16, 0);
  legR.castShadow = true;
  group.add(legR);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.24, 6, 12), shirtMat);
  torso.position.y = 0.45;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), skinMat);
  head.position.y = 0.77;
  head.castShadow = true;
  group.add(head);

  if (params.hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#E6C28B', roughness: 0.75 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 16), hatMat);
    brim.position.y = 0.85;
    group.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.09, 14), hatMat);
    crown.position.y = 0.9;
    group.add(crown);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 0.79;
    group.add(hair);
  }

  const phoneProp = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.09, 0.015),
    new THREE.MeshBasicMaterial({ color: '#FFD166' })
  );
  phoneProp.position.set(0.14, 0.52, 0.12);
  phoneProp.visible = false;
  group.add(phoneProp);

  return { group, legL, legR, phoneProp };
}

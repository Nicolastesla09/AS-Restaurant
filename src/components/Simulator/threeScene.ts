import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  FloatingFeedback,
  OpeningStage,
  OwnerSimState,
  PhoenixDaylight,
  SimCustomer,
  WeatherRegime,
} from '../../types/index.ts';
import {
  buildCustomerRig,
  buildDesertDioramaBase,
  buildPatioTable,
  buildSaguaroCactus,
  buildStorefrontAndProps,
  type CustomerMeshRig,
  type InteractiveTarget,
  type StorefrontRefs,
} from './threeProps.ts';

export interface ProjectedOverlayBubble {
  id: string;
  x: number;
  y: number;
  text: string;
}

export interface ProjectedFeedback {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
}

interface SteamPuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
}

export class PhoenixDioramaController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunOrb: THREE.Mesh;
  private moonGroup: THREE.Group;
  private starPoints: THREE.Points;
  private storefront: StorefrontRefs;

  private customerRigs = new Map<string, CustomerMeshRig>();
  private steamPuffs: SteamPuff[] = [];
  private steamAccum = 0;
  private rainGroup: THREE.Group;
  private rainDrops: RainDrop[] = [];
  private rainLines: THREE.LineSegments;
  private interactiveRoots: THREE.Object3D[];

  private currentHovered: InteractiveTarget | null = null;
  private lidLiftProgress = 0;
  private anhTargetX = -0.35;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D Sonoran Saigon miniature diorama of AS restaurant in Phoenix, Arizona'
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#F7C894');

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    this.camera.position.set(6.4, 5.1, 7.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0.15, 0.85, -0.35);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 14.5;
    this.controls.minPolarAngle = 0.42;
    this.controls.maxPolarAngle = 1.28;
    this.controls.update();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#FFF4DF', '#B87C5E', 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFEAD0', 1.65);
    this.sunLight.position.set(6, 9, 5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 26;
    const d = 6;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Sun Orb
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#FFE08A' })
    );
    this.sunOrb.position.set(6.5, 6.8, -7.2);
    this.scene.add(this.sunOrb);

    // Crescent Moon
    this.moonGroup = new THREE.Group();
    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#FFF5D6' })
    );
    this.moonGroup.add(moonDisc);
    this.moonGroup.position.set(5.8, 6.2, -7.2);
    this.moonGroup.visible = false;
    this.scene.add(this.moonGroup);

    // Stars (visible at night only)
    const starPositions = new Float32Array(70 * 3);
    for (let i = 0; i < 70; i++) {
      starPositions[i * 3] = ((i * 37) % 24) - 12;
      starPositions[i * 3 + 1] = 3.5 + ((i * 19) % 7);
      starPositions[i * 3 + 2] = -9 - ((i * 13) % 5);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#FFFDF5', size: 0.11, transparent: true, opacity: 0.85 })
    );
    this.starPoints.visible = false;
    this.scene.add(this.starPoints);

    // Diorama Scenery
    this.scene.add(buildDesertDioramaBase());
    this.scene.add(buildSaguaroCactus(-3.5, -2.8, 1.08));
    this.scene.add(buildSaguaroCactus(3.4, -2.4, 0.96));
    this.scene.add(buildSaguaroCactus(-3.3, 2.8, 0.88));
    this.scene.add(buildPatioTable(1.85, 1.45, '#C24522'));
    this.scene.add(buildPatioTable(2.75, 2.35, '#2F5E45'));

    this.storefront = buildStorefrontAndProps();
    this.scene.add(this.storefront.group);

    this.interactiveRoots = [
      this.storefront.signGroup,
      this.storefront.claypotInteractiveGroup,
      this.storefront.ticket001Group,
      this.storefront.mailboxGroup,
    ];

    // Rain streaks for Monsoon
    this.rainGroup = new THREE.Group();
    const dropCount = 90;
    const rainPos = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const drop: RainDrop = {
        x: (Math.random() - 0.5) * 9,
        y: Math.random() * 5.5,
        z: (Math.random() - 0.5) * 9,
        speed: 6.5 + Math.random() * 3.5,
      };
      this.rainDrops.push(drop);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: '#DDECF5', transparent: true, opacity: 0.55 })
    );
    this.rainGroup.add(this.rainLines);
    this.rainGroup.visible = false;
    this.scene.add(this.rainGroup);
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resetCamera() {
    this.camera.position.set(6.4, 5.1, 7.6);
    this.controls.target.set(0.15, 0.85, -0.35);
    this.controls.update();
  }

  public resize() {
    const width = Math.max(300, this.container.clientWidth);
    const height = Math.max(260, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public hitTest(clientX: number, clientY: number): InteractiveTarget | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.interactiveRoots, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      // Check if parent group is hidden (e.g. ticket001 when closed)
      let cur: THREE.Object3D | null = hit.object;
      let hidden = false;
      while (cur) {
        if (!cur.visible) {
          hidden = true;
          break;
        }
        cur = cur.parent;
      }
      if (hidden) continue;

      const target = hit.object.userData.interactive as InteractiveTarget | undefined;
      if (target) return target;
    }
    return null;
  }

  public setHovered(target: InteractiveTarget | null) {
    this.currentHovered = target;
  }

  public updateAndRender(params: {
    dt: number;
    totalSec: number;
    regime: WeatherRegime;
    daylight: PhoenixDaylight;
    openingStage: OpeningStage;
    ownerState: OwnerSimState;
    burnerCount: number;
    brbActive: boolean;
    reducedMotion: boolean;
    customers: SimCustomer[];
    feedbacks: FloatingFeedback[];
  }): {
    bubbles: ProjectedOverlayBubble[];
    feedbacks: ProjectedFeedback[];
  } {
    const {
      dt,
      totalSec,
      regime,
      daylight,
      openingStage,
      ownerState,
      burnerCount,
      brbActive,
      reducedMotion,
      customers,
      feedbacks,
    } = params;

    this.controls.update();

    // 1. Separated Sky & Lighting (Daylight controls night vs day; Weather controls storm/heat)
    const isNight = daylight === 'night';
    const isStorm = regime === 'MONSOON';

    if (isStorm) {
      this.scene.background = new THREE.Color('#8E8680');
      this.hemiLight.color.set('#D8D4D0');
      this.hemiLight.intensity = 0.78;
      this.sunLight.color.set('#E2DCD5');
      this.sunLight.intensity = 0.85;
      this.sunOrb.visible = false;
      this.moonGroup.visible = false;
      this.starPoints.visible = false;
    } else if (isNight) {
      this.scene.background = new THREE.Color('#2B2248');
      this.hemiLight.color.set('#7A6CA8');
      this.hemiLight.groundColor.set('#4D3932');
      this.hemiLight.intensity = 0.65;
      this.sunLight.color.set('#A5B4FC');
      this.sunLight.intensity = 0.58;
      this.sunOrb.visible = false;
      this.moonGroup.visible = true;
      this.starPoints.visible = true;
    } else if (daylight === 'dawn') {
      this.scene.background = new THREE.Color('#F2B187');
      this.hemiLight.color.set('#FFE3C4');
      this.hemiLight.intensity = 0.92;
      this.sunLight.color.set('#FFD09B');
      this.sunLight.intensity = 1.45;
      this.sunOrb.visible = true;
      this.moonGroup.visible = false;
      this.starPoints.visible = false;
    } else if (regime === 'HOT_DESERT') {
      this.scene.background = new THREE.Color('#FFD79A');
      this.hemiLight.color.set('#FFF9E8');
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.set('#FFF2CE');
      this.sunLight.intensity = 1.85;
      this.sunOrb.visible = true;
      this.moonGroup.visible = false;
      this.starPoints.visible = false;
    } else {
      // Golden Phoenix Afternoon (default daytime)
      this.scene.background = new THREE.Color('#F6C28B');
      this.hemiLight.color.set('#FFF3DC');
      this.hemiLight.groundColor.set('#B87C5E');
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.set('#FFE5B8');
      this.sunLight.intensity = 1.65;
      this.sunOrb.visible = true;
      this.moonGroup.visible = false;
      this.starPoints.visible = false;
    }

    // 2. Storefront open/closed state & lights
    const lightsOn = openingStage !== 'closed';
    this.storefront.signMesh.material = lightsOn
      ? this.storefront.signOpenMat
      : this.storefront.signClosedMat;

    const lanternPower = !lightsOn ? 0 : isNight ? 1.85 : 1.05;
    this.storefront.lanternLights.forEach((l) => {
      l.intensity = lanternPower;
    });
    this.storefront.lanternBulbMats.forEach((m) => {
      m.emissiveIntensity = lightsOn ? (isNight ? 1.4 : 0.85) : 0;
    });
    this.storefront.stringLight.intensity = lightsOn ? (isNight ? 1.5 : 0.7) : 0;
    this.storefront.stringBulbMats.forEach((m, idx) => {
      const flicker = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(totalSec * 3.5 + idx);
      m.color.set(lightsOn ? '#FFF6CC' : '#B8AAA0');
      m.emissiveIntensity = lightsOn ? 1.1 * flicker : 0;
    });

    // Oven glow
    const ovenLit = lightsOn && ownerState === 'MAKING_BANH_MI';
    this.storefront.ovenWindowMat.emissiveIntensity = ovenLit ? 1.6 : 0;
    this.storefront.ovenLight.intensity = ovenLit ? 1.4 : 0;

    // Burners count (1..4)
    this.storefront.burnerGroups.forEach((bg, idx) => {
      bg.visible = idx < burnerCount;
    });

    // Pot #1 lid lift animation
    const targetLid = openingStage === 'open' ? 1 : 0;
    this.lidLiftProgress = reducedMotion
      ? targetLid
      : THREE.MathUtils.lerp(this.lidLiftProgress, targetLid, Math.min(1, dt * 6));
    this.storefront.pot1Lid.position.y = 0.115 + this.lidLiftProgress * 0.16;
    this.storefront.pot1Lid.position.x = -this.lidLiftProgress * 0.12;
    this.storefront.pot1Lid.rotation.z = this.lidLiftProgress * 0.75;

    // Ticket #001 on counter
    this.storefront.ticket001Group.visible = openingStage === 'open';
    this.storefront.ticket001Group.scale.setScalar(
      this.currentHovered === 'ticket001' ? 1.15 : 1.0
    );

    // Sign hover scale
    this.storefront.signGroup.scale.setScalar(
      this.currentHovered === 'sign' ? 1.12 : 1.0
    );

    // Mailbox + pink carnation subtle hover highlight
    const mailboxRingMat = this.storefront.mailboxHoverRing.material as THREE.MeshBasicMaterial;
    mailboxRingMat.opacity = this.currentHovered === 'mailbox' ? 0.8 : 0;
    if (!reducedMotion && this.currentHovered === 'mailbox') {
      this.storefront.mailboxGroup.position.y = Math.sin(totalSec * 5) * 0.03;
    } else {
      this.storefront.mailboxGroup.position.y = 0;
    }

    // QR Stand glow
    this.storefront.qrHaloMat.opacity = brbActive
      ? reducedMotion
        ? 0.65
        : 0.45 + 0.35 * Math.sin(totalSec * 4)
      : 0;

    // 3. Owner Anh animation
    const showBrb = brbActive && openingStage === 'open';
    this.storefront.anhGroup.visible = !showBrb;
    this.storefront.brbCounterSign.visible = showBrb;

    if (!showBrb) {
      if (ownerState === 'MAKING_BANH_MI') this.anhTargetX = -1.1;
      else if (ownerState === 'COOKING_CLAYPOT' || ownerState === 'FIRST_GUEST_WAIT')
        this.anhTargetX = 0.45;
      else this.anhTargetX = -0.35;

      this.storefront.anhGroup.position.x = reducedMotion
        ? this.anhTargetX
        : THREE.MathUtils.lerp(this.storefront.anhGroup.position.x, this.anhTargetX, Math.min(1, dt * 5));

      if (!reducedMotion && ownerState !== 'CLOSED') {
        const armWave = Math.sin(totalSec * 7) * 0.25;
        this.storefront.anhArmL.rotation.x = -0.45 + armWave;
        this.storefront.anhArmR.rotation.x = -0.45 - armWave;
      }
    }

    // 4. Customer 3D rigs sync
    const activeIds = new Set(customers.map((c) => c.id));
    for (const [id, rig] of this.customerRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.group);
        this.customerRigs.delete(id);
      }
    }

    for (const c of customers) {
      let rig = this.customerRigs.get(c.id);
      if (!rig) {
        rig = buildCustomerRig({
          shirtColor: c.shirtColor,
          hairColor: c.hairColor,
          skinColor: c.skinColor,
          hasHat: c.hasHat,
        });
        this.scene.add(rig.group);
        this.customerRigs.set(c.id, rig);
      }

      const isWalking =
        c.state === 'WALKING_TO_QUEUE' ||
        c.state === 'WALKING_TO_QR' ||
        c.state === 'WALKING_TO_TABLE' ||
        c.state === 'LEAVING';
      const isSitting = c.state === 'SITTING_WAITING' || c.state === 'EATING';

      rig.group.position.set(c.gx, isSitting ? 0.14 : 0, c.gy);

      // Face movement direction
      const dx = c.targetGx - c.gx;
      const dz = c.targetGy - c.gy;
      if (Math.hypot(dx, dz) > 0.04) {
        rig.group.rotation.y = Math.atan2(dx, dz);
      } else if (c.state === 'WAITING_IN_QUEUE') {
        rig.group.rotation.y = Math.PI; // face counter
      }

      if (isWalking && !reducedMotion) {
        const swing = Math.sin(totalSec * 10 + c.gx * 2) * 0.45;
        rig.legL.rotation.x = swing;
        rig.legR.rotation.x = -swing;
      } else {
        rig.legL.rotation.x = 0;
        rig.legR.rotation.x = 0;
      }
      rig.phoneProp.visible = c.state === 'USING_QR';
    }

    // 5. 3D Rising Steam Puffs from Claypots
    if (!reducedMotion && lightsOn) {
      const heavySteam = ownerState === 'COOKING_CLAYPOT' || regime === 'COOL_EVENING';
      this.steamAccum += dt * (heavySteam ? 6 : 2.2);
      while (this.steamAccum >= 1) {
        this.steamAccum -= 1;
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 7, 7),
          new THREE.MeshBasicMaterial({ color: '#FFFDF9', transparent: true, opacity: 0.45 })
        );
        puff.position.set(
          this.storefront.steamOrigin.x + (Math.random() - 0.5) * 0.25,
          this.storefront.steamOrigin.y,
          this.storefront.steamOrigin.z + (Math.random() - 0.5) * 0.12
        );
        this.scene.add(puff);
        this.steamPuffs.push({
          mesh: puff,
          age: 0,
          maxAge: 1.35,
          vx: (Math.random() - 0.5) * 0.15,
          vy: 0.55 + Math.random() * 0.25,
          vz: (Math.random() - 0.5) * 0.15,
        });
      }
    }

    for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
      const sp = this.steamPuffs[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.scene.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        (sp.mesh.material as THREE.Material).dispose();
        this.steamPuffs.splice(i, 1);
      } else {
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        const s = 1 + (sp.age / sp.maxAge) * 1.4;
        sp.mesh.scale.setScalar(s);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity =
          (1 - sp.age / sp.maxAge) * 0.45;
      }
    }

    // 6. 3D Monsoon Rain Streaks
    this.rainGroup.visible = isStorm && !reducedMotion;
    if (this.rainGroup.visible) {
      const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.rainDrops.length; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= drop.speed * 0.28 * dt;
        if (drop.y < 0) {
          drop.y = 5.5;
          drop.x = (Math.random() - 0.5) * 9;
        }
        posAttr.setXYZ(i * 2, drop.x, drop.y, drop.z);
        posAttr.setXYZ(i * 2 + 1, drop.x - 0.1, drop.y + 0.35, drop.z);
      }
      posAttr.needsUpdate = true;
    }

    // 7. Render WebGL Frame
    this.renderer.render(this.scene, this.camera);

    // 8. Project 3D speech bubbles & floating feedback to 2D viewport coordinates
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const tmp = new THREE.Vector3();

    const projectedBubbles: ProjectedOverlayBubble[] = [];
    for (const c of customers) {
      if (!c.bubbleText || c.bubbleTimer <= 0) continue;
      tmp.set(c.gx, 1.18, c.gy).project(this.camera);
      if (tmp.z < 1) {
        const sx = (tmp.x * 0.5 + 0.5) * width;
        const sy = (-tmp.y * 0.5 + 0.5) * height;
        if (sx >= 24 && sx <= width - 24 && sy >= 18 && sy <= height - 18) {
          projectedBubbles.push({ id: c.id, x: sx, y: sy, text: c.bubbleText });
        }
      }
    }

    const projectedFeedbacks: ProjectedFeedback[] = [];
    for (const fb of feedbacks) {
      const progress = fb.age / fb.duration;
      tmp.set(fb.gx, 1.35 + progress * 0.85, fb.gy).project(this.camera);
      if (tmp.z < 1) {
        const sx = (tmp.x * 0.5 + 0.5) * width;
        const sy = (-tmp.y * 0.5 + 0.5) * height;
        projectedFeedbacks.push({
          id: fb.id,
          x: sx,
          y: sy,
          text: fb.text,
          color: fb.color,
          opacity: Math.max(0, 1 - Math.pow(progress, 1.5)),
        });
      }
    }

    return { bubbles: projectedBubbles, feedbacks: projectedFeedbacks };
  }

  public dispose() {
    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

// Contact shadows for the Battery saver tier: its shadow map is baked once for the scenery (people and cars cast nothing into
// it), so each person and car gets a soft dark disc on the ground instead. One InstancedMesh, one draw call, a handful of matrix
// writes per frame; there is nothing to render into a texture.
import { CircleGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';

export interface BlobShadows {
  readonly mesh: InstancedMesh;
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  /** Starts a frame's list. */
  begin(): void;
  /** A person standing at a ground point. */
  person(x: number, y: number, z: number): void;
  /** A car at a ground point heading `yaw` (radians about +Y). */
  car(x: number, y: number, z: number, yaw: number): void;
  /** Hides the unused instances and uploads the matrices. */
  end(): void;
  dispose(): void;
}

const PERSON_RADIUS_M = 0.62;
const CAR_HALF_LENGTH_M = 2.3;
const CAR_HALF_WIDTH_M = 1.05;

export function createBlobShadows(parent: Object3D, max = 64): BlobShadows {
  const geometry = new CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  // the plan's Night ink, never fully black
  const material = new MeshBasicMaterial({ color: new Color('#2B2440'), transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new InstancedMesh(geometry, material, max);
  mesh.name = 'BlobShadows';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.count = 0;
  mesh.visible = false;
  parent.add(mesh);
  const m = new Matrix4();
  const q = new Quaternion();
  const pos = new Vector3();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  let n = 0;
  let on = false;
  const put = (x: number, y: number, z: number, yaw: number, sx: number, sz: number) => {
    if (n >= max) return;
    q.setFromAxisAngle(up, yaw);
    pos.set(x, y + 0.04, z);
    scale.set(sx, 1, sz);
    m.compose(pos, q, scale);
    mesh.setMatrixAt(n++, m);
  };
  return {
    mesh,
    get enabled() {
      return on;
    },
    setEnabled(v) {
      on = v;
      mesh.visible = v && n > 0;
      if (!v) mesh.count = 0;
    },
    begin() {
      n = 0;
    },
    person: (x, y, z) => put(x, y, z, 0, PERSON_RADIUS_M, PERSON_RADIUS_M),
    car: (x, y, z, yaw) => put(x, y, z, yaw, CAR_HALF_WIDTH_M, CAR_HALF_LENGTH_M),
    end() {
      mesh.count = n;
      mesh.visible = on && n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

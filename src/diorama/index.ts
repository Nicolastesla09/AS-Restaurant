import {
  Color,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import sceneJson from '../content/scene.config.json' with { type: 'json' };

/** Ground colour from plan section 2.3 (desert sand). */
export const GROUND_COLOR = '#E9C79A';
/** Plan section 2.6: orthographic camera, pitch 50 degrees down, yaw 0. */
export const CAMERA_PITCH_DEG = 50;
export const CAMERA_YAW_DEG = 0;

export interface MiniPhoenix {
  dispose(): void;
}

/**
 * M0 skeleton: renderer, orthographic camera and a flat ground plane.
 * The ground size comes from content/scene.config.json (radius_m), not from hard-coded coordinates.
 * Renders on demand (initial frame and on resize), so there is no continuous animation.
 */
export function createMiniPhoenix(container: HTMLElement): MiniPhoenix {
  const radius = Math.max(1, Number(sceneJson.radius_m));

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Mini Phoenix');
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color(GROUND_COLOR);

  const groundGeometry = new PlaneGeometry(radius * 2, radius * 2);
  const groundMaterial = new MeshBasicMaterial({ color: new Color(GROUND_COLOR) });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, radius * 10);
  const pitch = (CAMERA_PITCH_DEG * Math.PI) / 180;
  const yaw = (CAMERA_YAW_DEG * Math.PI) / 180;
  const distance = radius * 3;
  const target = new Vector3(0, 0, 0);
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    target.y + Math.sin(pitch) * distance,
    target.z + Math.cos(yaw) * Math.cos(pitch) * distance
  );
  camera.lookAt(target);

  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    const halfHeight = radius * 0.5;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  };

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  resize();

  let disposed = false;
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      observer?.disconnect();
      groundGeometry.dispose();
      groundMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

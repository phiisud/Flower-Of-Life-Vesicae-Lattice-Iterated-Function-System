import {
  DataTexture,
  FloatType,
  Matrix4,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import quadVert from "./shaders/quad.vert?raw";
import quadFrag from "./shaders/quad.frag?raw";
import { createUI, UIState } from "./ui";
import { runIFS } from "./ifs/ifs";

const MAX_GROUPS = 256;
const GROUP_SIZE = 6;

const container = document.getElementById("app");
if (!container) {
  throw new Error("Missing #app container");
}

container.style.position = "relative";
container.style.display = "flex";
container.style.alignItems = "center";
container.style.justifyContent = "center";

const canvas = document.createElement("canvas");
canvas.style.display = "block";
container.appendChild(canvas);

const context = canvas.getContext("webgl2", { antialias: true });
if (!context) {
  throw new Error("WebGL2 not supported");
}

const renderer = new WebGLRenderer({ canvas, context });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.debug.checkShaderErrors = true;

const scene = new Scene();
const orthoCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

const orbitCamera = new PerspectiveCamera(45, 16 / 9, 0.1, 50);
orbitCamera.position.set(3.5, 2.4, 3.5);

const controls = new OrbitControls(orbitCamera, canvas);
controls.enableDamping = true;
controls.target.set(0, 0.1, 0);

const dataTexture = new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType);
dataTexture.needsUpdate = true;
dataTexture.magFilter = NearestFilter;
dataTexture.minFilter = NearestFilter;
dataTexture.generateMipmaps = false;

const uniforms = {
  u_resolution: { value: new Vector2(1, 1) },
  u_invViewProj: { value: new Matrix4() },
  u_camPos: { value: new Vector3() },
  u_dataTex: { value: dataTexture },
  u_groupCount: { value: 0 },
  u_density: { value: 1.2 },
  u_softness: { value: 0.15 },
  u_stepSize: { value: 0.08 },
  u_rMul: { value: 1.0 },
  u_aMul: { value: 0.55 },
  u_hMul: { value: 1.0 },
  u_showBody: { value: 1 },
  u_showSeams: { value: 1 },
  u_showCore: { value: 1 },
  u_renderMode: { value: 0 }
};

const material = new ShaderMaterial({
  vertexShader: quadVert,
  fragmentShader: quadFrag,
  uniforms,
  glslVersion: 3
});

const quad = new Mesh(new PlaneGeometry(2, 2), material);
scene.add(quad);

const state: UIState = {
  showBody: true,
  showSeams: true,
  showCore: true,
  maxDepth: 2,
  maxSeeds: 200,
  density: uniforms.u_density.value,
  softness: uniforms.u_softness.value,
  stepSize: uniforms.u_stepSize.value,
  rMul: uniforms.u_rMul.value,
  aMul: uniforms.u_aMul.value,
  hMul: uniforms.u_hMul.value,
  renderMode: "GroupRaymarch"
};

const ifsParams = {
  vesicaOffset: 1.0,
  childOffset: 1.65,
  scaleDecay: 0.92
};

function rebuildIFS() {
  const { instances, groupCount } = runIFS(state.maxDepth, state.maxSeeds, ifsParams);
  const cappedGroups = Math.min(groupCount, MAX_GROUPS);
  const totalInstances = cappedGroups * GROUP_SIZE;
  const safeInstances = Math.max(totalInstances, 1);
  const data = new Float32Array(safeInstances * 2 * 4);

  for (let i = 0; i < totalInstances; i += 1) {
    const instance = instances[i];
    if (!instance) {
      break;
    }
    const base = i * 8;
    const quat = instance.quat.clone().normalize();
    const wSign = quat.w >= 0 ? 1 : -1;

    data[base + 0] = instance.center.x;
    data[base + 1] = instance.center.y;
    data[base + 2] = instance.center.z;
    data[base + 3] = instance.scale * wSign;

    data[base + 4] = quat.x;
    data[base + 5] = quat.y;
    data[base + 6] = quat.z;
    data[base + 7] = instance.groupId;
  }

  const width = safeInstances * 2;
  dataTexture.image.data = data;
  dataTexture.image.width = width;
  dataTexture.image.height = 1;
  dataTexture.needsUpdate = true;

  uniforms.u_groupCount.value = cappedGroups;

  console.groupCollapsed("[VesicaIFS] rebuildIFS");
  console.log("Seeds processed:", groupCount);
  console.log("Groups capped:", cappedGroups);
  console.log("Instances:", totalInstances);
  console.log("Data texture size:", width, "x 1");
  console.log("First instance:", instances[0]);
  console.groupEnd();
}

function syncUniforms() {
  uniforms.u_density.value = state.density;
  uniforms.u_softness.value = state.softness;
  uniforms.u_stepSize.value = state.stepSize;
  uniforms.u_rMul.value = state.rMul;
  uniforms.u_aMul.value = state.aMul;
  uniforms.u_hMul.value = state.hMul;
  uniforms.u_showBody.value = state.showBody ? 1 : 0;
  uniforms.u_showSeams.value = state.showSeams ? 1 : 0;
  uniforms.u_showCore.value = state.showCore ? 1 : 0;
  uniforms.u_renderMode.value = state.renderMode === "GroupRaymarch" ? 0 : 1;
}

createUI(state, {
  onIFSChange: () => {
    rebuildIFS();
    syncUniforms();
  },
  onRenderChange: () => {
    syncUniforms();
  }
});

function resize() {
  const targetAspect = 16 / 9;
  const windowAspect = window.innerWidth / window.innerHeight;
  let width = window.innerWidth;
  let height = window.innerHeight;

  if (windowAspect > targetAspect) {
    height = window.innerHeight;
    width = height * targetAspect;
  } else {
    width = window.innerWidth;
    height = width / targetAspect;
  }

  renderer.setSize(width, height, false);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  uniforms.u_resolution.value.set(width, height);
  orbitCamera.aspect = width / height;
  orbitCamera.updateProjectionMatrix();
}

window.addEventListener("resize", resize);

console.groupCollapsed("[VesicaIFS] startup");
console.log("WebGL2:", renderer.capabilities.isWebGL2);
console.log("Max textures:", renderer.capabilities.maxTextures);
console.log("Max vertex textures:", renderer.capabilities.maxVertexTextures);
console.log("Float textures:", renderer.extensions.has("EXT_color_buffer_float"));
console.log("Device pixel ratio:", window.devicePixelRatio);
console.groupEnd();

rebuildIFS();
syncUniforms();
resize();

const invViewProj = new Matrix4();
const viewProj = new Matrix4();

renderer.setAnimationLoop(() => {
  controls.update();

  orbitCamera.updateMatrixWorld();
  viewProj.multiplyMatrices(orbitCamera.projectionMatrix, orbitCamera.matrixWorldInverse);
  invViewProj.copy(viewProj).invert();
  uniforms.u_invViewProj.value.copy(invViewProj);
  uniforms.u_camPos.value.copy(orbitCamera.position);

  renderer.render(scene, orthoCamera);
});

import GUI from "lil-gui";

export type UIState = {
  showBody: boolean;
  showSeams: boolean;
  showCore: boolean;
  maxDepth: number;
  maxSeeds: number;
  density: number;
  softness: number;
  stepSize: number;
  rMul: number;
  aMul: number;
  hMul: number;
  renderMode: "GroupRaymarch" | "BodyOnlyFast";
};

export type UIHandlers = {
  onIFSChange: () => void;
  onRenderChange: () => void;
};

export function createUI(state: UIState, handlers: UIHandlers): GUI {
  const gui = new GUI({ title: "Vesica IFS" });
  gui.add(state, "renderMode", ["GroupRaymarch", "BodyOnlyFast"]).onChange(() => {
    handlers.onRenderChange();
  });
  const group = gui.addFolder("Components");
  group.add(state, "showBody").onChange(handlers.onRenderChange);
  group.add(state, "showSeams").onChange(handlers.onRenderChange);
  group.add(state, "showCore").onChange(handlers.onRenderChange);

  const ifs = gui.addFolder("IFS");
  ifs.add(state, "maxDepth", 0, 5, 1).onChange(handlers.onIFSChange);
  ifs.add(state, "maxSeeds", 1, 500, 1).onChange(handlers.onIFSChange);

  const marching = gui.addFolder("Raymarch");
  marching.add(state, "density", 0.1, 4, 0.05).onChange(handlers.onRenderChange);
  marching.add(state, "softness", 0.02, 0.6, 0.01).onChange(handlers.onRenderChange);
  marching.add(state, "stepSize", 0.02, 0.4, 0.01).onChange(handlers.onRenderChange);
  marching.add(state, "rMul", 0.6, 1.6, 0.01).onChange(handlers.onRenderChange);
  marching.add(state, "aMul", 0.3, 1.2, 0.01).onChange(handlers.onRenderChange);
  marching.add(state, "hMul", 0.5, 2.0, 0.01).onChange(handlers.onRenderChange);

  gui.close();
  return gui;
}

import * as T from "three";
import { makeMascot } from "../mascots";
import { pose } from "./physics";

export function batter(avatar: string, canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4, 4, 3, -3, 0.1, 50);
  camera.position.set(0, 2, 14);
  const key = new T.DirectionalLight(0xfff3de, 2.1),
    rim = new T.DirectionalLight(0xc0fff2, 3.4);
  key.position.set(-4, 7, 5);
  rim.position.set(4, 4, -3);
  const model = makeMascot(avatar),
    swing = model.batting();
  scene.add(key, rim, new T.HemisphereLight(0xe2faff, 0xf2cdc6, 1.57), model.root);
  let previous = "";
  return {
    resize(unit: number, crease: number, base: number) {
      const ratio = Math.min(2, devicePixelRatio);
      renderer.setSize(Math.round(8 * unit * ratio), Math.round(6 * unit * ratio), false);
      Object.assign(canvas.style, {
        left: `${crease - 4 * unit}px`,
        top: `${base - 5 * unit}px`,
        width: `${8 * unit}px`,
        height: `${6 * unit}px`,
      });
      previous = "";
    },
    draw(ms: number, runs: number, hop: number) {
      const p = pose(ms, runs);
      const key = [p.angle, p.step, p.y, hop].join("/");
      if (key === previous) return;
      previous = key;
      swing(p.angle, p.x, p.y, p.step, p.lean, hop);
      renderer.render(scene, camera);
    },
    dispose() {
      model.dispose();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}

import { Quaternion, Vector3 } from "three";

export type Seed = {
  id: number;
  p: Vector3;
  q: Quaternion;
  l: number;
  incomingK?: number;
  depth: number;
};

export type VesicaInstance = {
  center: Vector3;
  quat: Quaternion;
  scale: number;
  groupId: number;
};

export type IFSParams = {
  vesicaOffset: number;
  childOffset: number;
  scaleDecay: number;
};

const DIRECTIONS: Vector3[] = Array.from({ length: 6 }, (_, k) => {
  const angle = (Math.PI / 3) * k;
  return new Vector3(Math.cos(angle), 0, Math.sin(angle));
});

const TEMP_VEC = new Vector3();
const TEMP_QUAT = new Quaternion();

export function runIFS(
  maxDepth: number,
  maxSeeds: number,
  params: IFSParams
): { instances: VesicaInstance[]; groupCount: number } {
  const instances: VesicaInstance[] = [];
  const queue: Seed[] = [
    {
      id: 0,
      p: new Vector3(0, 0, 0),
      q: new Quaternion(),
      l: 1,
      depth: 0
    }
  ];

  let seedId = 1;
  let processedSeeds = 0;

  while (queue.length > 0 && processedSeeds < maxSeeds) {
    const seed = queue.shift();
    if (!seed) {
      break;
    }

    processedSeeds += 1;
    const s = seed.l * params.vesicaOffset;

    for (let k = 0; k < 6; k += 1) {
      TEMP_QUAT.setFromAxisAngle(new Vector3(0, 1, 0), (Math.PI / 3) * k);
      const vesicaQuat = seed.q.clone().multiply(TEMP_QUAT);
      const dir = TEMP_VEC.copy(DIRECTIONS[k]).applyQuaternion(seed.q);
      const center = seed.p.clone().addScaledVector(dir, s);

      instances.push({
        center,
        quat: vesicaQuat,
        scale: seed.l,
        groupId: seed.id
      });
    }

    if (seed.depth >= maxDepth) {
      continue;
    }

    const childScale = seed.l * params.scaleDecay;
    const L = seed.l * params.childOffset;

    for (let k = 0; k < 6; k += 1) {
      if (seed.incomingK !== undefined && k === seed.incomingK) {
        continue;
      }
      if (queue.length + processedSeeds >= maxSeeds) {
        break;
      }

      TEMP_QUAT.setFromAxisAngle(new Vector3(0, 1, 0), (Math.PI / 3) * k);
      const childQuat = seed.q.clone().multiply(TEMP_QUAT);
      const dir = TEMP_VEC.copy(DIRECTIONS[k]).applyQuaternion(seed.q);
      const childPos = seed.p.clone().addScaledVector(dir, L);

      queue.push({
        id: seedId,
        p: childPos,
        q: childQuat,
        l: childScale,
        incomingK: (k + 3) % 6,
        depth: seed.depth + 1
      });
      seedId += 1;
    }
  }

  return { instances, groupCount: processedSeeds };
}

import * as T from 'three';

// Rest pose in barrel space, from point of shoulder / hip to coronet.
// The same landmarks define the bind skin and the lengths used by the solver.
function leg(points:number[][]){
  const joints=points.map(p=>new T.Vector3(...p));
  const lengths=joints.slice(1).map((p,i)=>Math.hypot(p.y-joints[i].y,p.z-joints[i].z));
  return {joints,lengths};
}
export const foreleg=leg([
  [.244,1.420,-.746], [.222,1.063,-.442], [.202,.592,-.522], [.202,.166,-.529], [.202,.077,-.595]
]);
export const hindleg=leg([
  [.216,1.595,.620], [.235,1.065,.399], [.235,.590,.720], [.235,.166,.640], [.235,.077,.574]
]);

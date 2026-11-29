import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const scratch = new T.Matrix4();
const transform = new T.Object3D();
function paint(geometry, color, edge=0) {
  const ink=new T.Color(color);
  const values = new Float32Array(geometry.attributes.position.count*3);
  const normal=geometry.attributes.normal, uv=geometry.attributes.uv;
  for(let i=0;i<normal.count;i++) {
    ink.toArray(values,i*3);
    
  }
  geometry.setAttribute('color',new T.BufferAttribute(values,3));
  geometry.clearGroups();
  return geometry;
}
function position(g,x,y,z,rx,ry,rz) {
  transform.position.set(x,y,z);
  transform.rotation.set(rx,ry,rz);
  transform.updateMatrix();
  return g.applyMatrix4(transform.matrix);
}
export function card(poly, color, depth=.075, x=0,y=0,z=0, rx=0,ry=0,rz=0) {
  const shape = new T.Shape();
  poly.forEach(([a,b],i)=>i ? shape.lineTo(a,b) : shape.moveTo(a,b));
  shape.closePath();
  return position(paint(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),color,.49),x,y,z,rx,ry,rz);
}
export function box(w,h,d,c,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
  return position(paint(new T.BoxGeometry(w,h,d).toNonIndexed(),c,.24),x,y,z,rx,ry,rz);
}
export function stone(w,h,d,c,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
  const g = new T.DodecahedronGeometry(1);
  g.scale(w,h,d);
  return position(paint(g,c,.21),x,y,z,rx,ry,rz);
}
export function beam(a,b,width,c,depth=width) {
  const from=new T.Vector3(...a), to=new T.Vector3(...b), delta=to.clone().sub(from);
  transform.position.copy(from.addScaledVector(delta,.5));
  transform.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
  transform.updateMatrix();
  return paint(new T.BoxGeometry(width,delta.length(),depth).toNonIndexed(),c,.2).applyMatrix4(transform.matrix);
}
export function place(geometry,x,y,z,angle=0,scale=1) {
  transform.position.set(x,y,z);
  transform.rotation.set(0,angle,0);
  transform.scale.setScalar(scale);
  transform.updateMatrix();
  scratch.copy(transform.matrix);
  transform.scale.setScalar(1);
  return geometry.applyMatrix4(scratch);
}
export function merge(parts) {
  const result=mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}
export const diamond = [[0,.52],[-.38,.05],[0,-.51],[.38,.05]];



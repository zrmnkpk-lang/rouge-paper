import { Matrix4, Object3D, Raycaster, Vector3 } from 'three';
import { bookVision, heroHeight } from '../core/book-vision.js';
import { loadedImage } from '../core/assets.js';

// Test a handful of finite sightlines across the silhouette, including crouched poses.
export function createSightlines() {
  const rays=Array.from({length:5},()=>new Raycaster());
  const target=new Vector3(), side=new Vector3(), cameraPoint=new Vector3();
  const samples=[[0,.16],[0,.55],[0,.9],[-.33,.62],[.33,.62]];
  const hits=[];
  let px=0,pz=0,dx=0,dz=0,lengthSq=0,active=false;
  return {
    rays,
    update(camera,p,floor,head) {
      active=Boolean(head) && bookVision.occluderOpacity<100;
      if(!active)return;
      cameraPoint.setFromMatrixPosition(camera.matrixWorld);
      side.setFromMatrixColumn(camera.matrixWorld,0);
      px=p.x;pz=p.z;dx=cameraPoint.x-px;dz=cameraPoint.z-pz;lengthSq=dx*dx+dz*dz;
      const height=Math.max(.65,Math.min(heroHeight,head.y-floor-.32));
      samples.forEach(([width,h],i)=>{
        target.set(px,floor+height*h,pz).addScaledVector(side,width*bookVision.heroScale);
        const ray=rays[i];ray.near=camera.near;ray.far=cameraPoint.distanceTo(target)-.015;
        ray.set(cameraPoint,target.sub(cameraPoint).normalize());
      });
    },
    near(x,z,radius) {
      if(!active)return false;
      const t=Math.max(0,Math.min(1,((x-px)*dx+(z-pz)*dz)/(lengthSq||1)));
      return (x-px-t*dx)**2+(z-pz-t*dz)**2<(radius+.5)**2;
    },
    intersects(mesh) {
      return rays.some(ray=>{hits.length=0;mesh.raycast(ray,hits);return hits.length>0;});
    }
  };
}

export function fadeOpacity(previous,blocked,dt) {
  const target=blocked?bookVision.occluderOpacity/100:1;
  const next=target+(previous-target)*(dt>0?Math.exp(-dt*15):0);
  return Math.abs(next-target)<.005?target:next;
}

export function createCardHitTest(imagePath,atlasSize) {
  const masks=new Map(),inverse=new Matrix4(),start=new Vector3(),end=new Vector3();
  const image=loadedImage(imagePath);
  const pose=new Object3D();
  function maskFor(frame) {
    if(masks.has(frame))return masks.get(frame);
    const canvas=document.createElement('canvas');
    canvas.width=64;canvas.height=64;
    const ctx=canvas.getContext('2d');
    const [x,y,w,h]=frame.rect??[frame.x,frame.y,frame.w,frame.h];
    const sx=image.naturalWidth/atlasSize[0],sy=image.naturalHeight/atlasSize[1];
    ctx.drawImage(image,x*sx,y*sy,w*sx,h*sy,0,0,64,64);
    const mask=ctx.getImageData(0,0,64,64).data;
    masks.set(frame,mask);return mask;
  }
  return (sight,frame,x,y,z,width,height,tilt,angle,swing)=>{
    if(!sight.near(x,z,height+Math.abs(width)*.5))return false;
    pose.position.set(x,y,z);pose.rotation.set(tilt,angle,swing,'YXZ');
    pose.scale.set(width,height,1);
    pose.updateMatrix();
    inverse.copy(pose.matrix).invert();
    const mask=maskFor(frame);
    return sight.rays.some(({ray,near,far})=>{
      ray.at(near,start).applyMatrix4(inverse);
      ray.at(far,end).applyMatrix4(inverse);
      const t=start.z/(start.z-end.z);
      if(!(t>=0 && t<=1))return false;
      const u=start.x+(end.x-start.x)*t+.5, v=1-start.y-(end.y-start.y)*t;
      return u>=0 && u<1 && v>=0 && v<1 && mask[4*(Math.floor(v*64)*64+Math.floor(u*64))+3]>=122;
    });
  };
}


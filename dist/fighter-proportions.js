// Art-space retargeting only: keep all gameplay coordinates and x reaches untouched.
const ANKLE=17;
export const LIMB_EXTENSION=1.28;
export function renderHeight(height){
  return height>ANKLE ? ANKLE+(height-ANKLE)*LIMB_EXTENSION : height;
}
export function retargetArtPose(joints){
  return joints.map(([x,y])=>[x,-renderHeight(-y)]);
}

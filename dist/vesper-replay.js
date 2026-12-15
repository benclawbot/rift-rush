// This scripted replay uses the actual Combat API. Nothing in the gameplay
// simulator branches on this demo or on whether effects are visible.
export const lastReplayTick=306;
export const replayStartX=Object.freeze([573,706]);
export function replayControls(t){
  return [
    {kick:t===52,punch:t===91,heavy:t===133,right:(t>80&&t<91)||(t>=124&&t<133)},
    {guard:t>=38&&t<=82,punch:t===144,left:t>=185&&t<=195,throw:t===217},
  ];
}

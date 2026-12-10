export function randomSource(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
}

// A tiny seeded PRNG (mulberry32) so the screenshot scenes are reproducible:
// the same seed always stages the same fight. Live play seeds from
// Math.random, so no two matches play alike.

export function createRandom(seed) {
  // Keep the state a 32-bit unsigned integer, as the algorithm expects.
  let a = seed >>> 0;
  return {
    // The next uniform number in [0, 1).
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    // A uniform number in [min, max).
    range(min, max) {
      return min + this.next() * (max - min);
    },
    // One element of the list, uniformly at random.
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}

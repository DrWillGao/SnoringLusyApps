/**
 * Simple utility functions for generating consistent hashes
 * Used for deterministic synthetic data generation
 */

/**
 * Generates a simple numeric hash from a string
 * @param str Input string to hash
 * @returns A numeric hash value
 */
export function generateHash(str: string): number {
  let hash = 0;
  if (str.length === 0) return hash;
  
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  
  return Math.abs(hash);
}

/**
 * Generates a predictable "random" number between min and max based on a seed
 * @param seed A seed value for consistent randomness
 * @param min Minimum value (inclusive)
 * @param max Maximum value (exclusive)
 */
export function seededRandom(seed: number, min: number, max: number): number {
  // Simple LCG-based pseudorandom number generator
  const a = 1664525;
  const c = 1013904223;
  const m = Math.pow(2, 32);
  
  // Generate next seed
  const nextSeed = (a * seed + c) % m;
  
  // Scale to desired range
  return min + (nextSeed / m) * (max - min);
}

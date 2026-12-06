export const OBSERVATORY = "elysium-observatory";
export const sightingStones = ["outer", "middle", "inner"].map(
  (ring) => `elysium-ring-${ring}`,
);

export const voidRoom = (number) =>
  `elysium-void-${String(number).padStart(3, "0")}`;

export function voidNumber(place) {
  const match = /^elysium-void-(\d{3})$/u.exec(place);
  return match ? Number(match[1]) : null;
}

function prime(number) {
  if (number < 2) return false;
  for (let factor = 2; factor * factor <= number; factor++)
    if (number % factor === 0) return false;
  return true;
}

export const socketNumber = (number) =>
  Number.isSafeInteger(number) && (number === 1 || prime(number));

export function sightingProduct(address) {
  return Array.isArray(address) && address.length === sightingStones.length &&
    address.every(socketNumber)
    ? address.reduce((product, number) => product * number, 1)
    : null;
}

export function companionPrime(product, limit) {
  if (product === 4 || product === 6) return product + 1;
  if (product < 10) return null;
  for (let next = product + 1; next <= limit; next++)
    if (prime(next)) return next;
  return null;
}

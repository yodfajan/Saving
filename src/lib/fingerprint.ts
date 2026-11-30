/**
 * Fingerprint of a photo's bytes, used to spot the same photo being imported twice.
 * Two 32-bit FNV-1a hashes with different seeds plus the size: fast, and works on
 * plain-http pages too (crypto.subtle is only available on HTTPS / localhost).
 */
export function fingerprintBytes(bytes: Uint8Array) {
  let a = 0x811c9dc5
  let b = 0x01000193 ^ 0x9e3779b9
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193)
    b = Math.imul(b ^ bytes[i], 0x01000193) ^ (i & 0xff)
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0')
  return `${bytes.length.toString(36)}-${hex(a)}${hex(b)}`
}

export async function fingerprint(blob: Blob) {
  return fingerprintBytes(new Uint8Array(await blob.arrayBuffer()))
}

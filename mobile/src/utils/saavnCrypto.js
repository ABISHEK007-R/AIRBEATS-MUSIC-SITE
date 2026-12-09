import { mediaSafety } from './mediaSafety.js';

// Standard DES tables used strictly to decode public HTTPS JioSaavn CDN audio URLs locally.
const IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

const FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];

const E_BIT = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
  16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];

const P_PERM = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];

const PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];

const PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4,
  26, 8, 16, 7, 27, 20, 13, 2, 41, 52, 31, 37, 47, 55, 30, 40,
  51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const SBOX = [
  [
    [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7],
    [0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8],
    [4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0],
    [15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13],
  ],
  [
    [15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10],
    [3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5],
    [0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15],
    [13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9],
  ],
  [
    [10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8],
    [13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1],
    [13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7],
    [1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12],
  ],
  [
    [7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15],
    [13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9],
    [10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4],
    [3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14],
  ],
  [
    [2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9],
    [14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6],
    [4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14],
    [11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3],
  ],
  [
    [12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11],
    [10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8],
    [9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6],
    [4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13],
  ],
  [
    [4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1],
    [13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6],
    [1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2],
    [6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12],
  ],
  [
    [13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7],
    [1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2],
    [7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8],
    [2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11],
  ],
];

function bytesToBits(bytes) {
  const bits = new Array(bytes.length * 8);
  for (let i = 0; i < bytes.length; i += 1) {
    for (let b = 0; b < 8; b += 1) {
      bits[i * 8 + b] = (bytes[i] >> (7 - b)) & 1;
    }
  }
  return bits;
}

function bitsToBytes(bits) {
  const bytes = new Uint8Array(bits.length >> 3);
  for (let i = 0; i < bytes.length; i += 1) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | bits[i * 8 + b];
    }
    bytes[i] = val;
  }
  return bytes;
}

function permute(bits, table) {
  return table.map((pos) => bits[pos - 1]);
}

function rotateLeft(bits, shift) {
  return bits.slice(shift).concat(bits.slice(0, shift));
}

function generateSubkeys(keyStr) {
  const keyBytes = new Uint8Array(8);
  for (let i = 0; i < 8; i += 1) {
    keyBytes[i] = keyStr.charCodeAt(i) & 0xff;
  }
  const pc1 = permute(bytesToBits(keyBytes), PC1);
  let left = pc1.slice(0, 28);
  let right = pc1.slice(28, 56);
  const subkeys = [];
  for (let r = 0; r < 16; r += 1) {
    left = rotateLeft(left, SHIFTS[r]);
    right = rotateLeft(right, SHIFTS[r]);
    subkeys.push(permute(left.concat(right), PC2));
  }
  return subkeys;
}

const SAAVN_SUBKEYS = generateSubkeys('38346591');

function desFeistel(right32, subkey48) {
  const expanded = permute(right32, E_BIT);
  const sOut = [];
  for (let box = 0; box < 8; box += 1) {
    const o = box * 6;
    const b0 = expanded[o] ^ subkey48[o];
    const b1 = expanded[o + 1] ^ subkey48[o + 1];
    const b2 = expanded[o + 2] ^ subkey48[o + 2];
    const b3 = expanded[o + 3] ^ subkey48[o + 3];
    const b4 = expanded[o + 4] ^ subkey48[o + 4];
    const b5 = expanded[o + 5] ^ subkey48[o + 5];
    const row = (b0 << 1) | b5;
    const col = (b1 << 3) | (b2 << 2) | (b3 << 1) | b4;
    const val = SBOX[box][row][col];
    sOut.push((val >> 3) & 1, (val >> 2) & 1, (val >> 1) & 1, val & 1);
  }
  return permute(sOut, P_PERM);
}

function decryptBlock(block8) {
  const ip = permute(bytesToBits(block8), IP);
  let left = ip.slice(0, 32);
  let right = ip.slice(32, 64);

  for (let r = 15; r >= 0; r -= 1) {
    const f = desFeistel(right, SAAVN_SUBKEYS[r]);
    const nextRight = left.map((bit, i) => bit ^ f[i]);
    left = right;
    right = nextRight;
  }

  const fpBits = permute(right.concat(left), FP);
  return bitsToBytes(fpBits);
}

const B64_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64(b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean || clean.length % 4 !== 0) return null;
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = B64_ALPHA.indexOf(clean[i]);
    const c2 = B64_ALPHA.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? -1 : B64_ALPHA.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? -1 : B64_ALPHA.indexOf(clean[i + 3]);
    if (c1 < 0 || c2 < 0) return null;
    const triplet = (c1 << 18) | (c2 << 12) | ((c3 >= 0 ? c3 : 0) << 6) | (c4 >= 0 ? c4 : 0);
    out.push((triplet >> 16) & 0xff);
    if (c3 >= 0) out.push((triplet >> 8) & 0xff);
    if (c4 >= 0) out.push(triplet & 0xff);
  }
  return new Uint8Array(out);
}

export function decryptSaavnMediaUrl(encryptedBase64, has320 = true) {
  const cipherBytes = decodeBase64(encryptedBase64);
  if (!cipherBytes || cipherBytes.length === 0 || cipherBytes.length % 8 !== 0) {
    return null;
  }
  const plain = new Uint8Array(cipherBytes.length);
  for (let offset = 0; offset < cipherBytes.length; offset += 8) {
    const dec = decryptBlock(cipherBytes.subarray(offset, offset + 8));
    plain.set(dec, offset);
  }

  const pad = plain[plain.length - 1];
  if (pad < 1 || pad > 8) return null;
  const unpadded = plain.subarray(0, plain.length - pad);

  let decoded = '';
  for (let i = 0; i < unpadded.length; i += 1) {
    decoded += String.fromCharCode(unpadded[i]);
  }

  const normalized = decoded
    .replace(/^http:\/\//i, 'https://')
    .replace(/_96\.mp4$/i, has320 ? '_320.mp4' : '_160.mp4');

  return mediaSafety.validateTrustedAudioUrl(normalized);
}

import crypto from 'crypto';
import dns from 'dns';
import tls from 'tls';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const CHROMIUM_MAJOR_VERSION = '143';
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH = 11644473600;

const SHA256_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA256_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a,
  0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];
const SHA256_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba,
  0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6,
  0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33,
  0xd258b060, 0x72766564,
];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_BLOCK_CONSTANTS = [
  ...SHA256_ROUND_CONSTANTS.slice(0, 14),
  SHA256_ADJUSTMENT,
  ...SHA256_ROUND_CONSTANTS.slice(15),
];
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS: [number, number][] = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

let clockSkewSeconds = 0;
let cachedEdgeIpv4: { ip: string; expiresAt: number } | null = null;
const langCooldownUntil = new Map<string, number>();

async function resolveEdgeIpv4(): Promise<string> {
  const now = Date.now();
  if (cachedEdgeIpv4 && cachedEdgeIpv4.expiresAt > now) {
    return cachedEdgeIpv4.ip;
  }
  try {
    const res = await dns.promises.lookup('speech.platform.bing.com', { family: 4 });
    cachedEdgeIpv4 = { ip: res.address, expiresAt: now + 5 * 60 * 1000 };
    return res.address;
  } catch {
    return 'speech.platform.bing.com';
  }
}

function u32(v: number): number {
  return v >>> 0;
}

function add32(...vals: number[]): number {
  let acc = 0;
  for (const v of vals) {
    acc = (acc + (v >>> 0)) >>> 0;
  }
  return acc;
}

function mul32(a: number, b: number): number {
  return Math.imul(a >>> 0, b >>> 0) >>> 0;
}

function rotr32(v: number, n: number): number {
  const x = v >>> 0;
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

function rol16(v: number): number {
  const x = v >>> 0;
  return ((x << 16) | (x >>> 16)) >>> 0;
}

function sigma0(v: number): number {
  const x = v >>> 0;
  return (rotr32(x, 7) ^ rotr32(x, 18) ^ (x >>> 3)) >>> 0;
}

function sigma1(v: number): number {
  const x = v >>> 0;
  return (rotr32(x, 17) ^ rotr32(x, 19) ^ (x >>> 10)) >>> 0;
}

function bigSigma0(v: number): number {
  return (rotr32(v, 2) ^ rotr32(v, 13) ^ rotr32(v, 22)) >>> 0;
}

function bigSigma1(v: number): number {
  return (rotr32(v, 6) ^ rotr32(v, 11) ^ rotr32(v, 25)) >>> 0;
}

function sha256Rounds(state: number[], words: number[], firstRound = 0): number[] {
  let [a, b, c, d, e, f, g, h] = state.map(u32);
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  for (let i = firstRound; i < 64; i++) {
    const ch = (g ^ (e & (f ^ g))) >>> 0;
    const maj = ((a & b) | (c & (a | b))) >>> 0;
    const t1 = add32(h, bigSigma1(e), ch, constants[i], words[i]);
    const t2 = add32(bigSigma0(a), maj);
    h = g;
    g = f;
    f = e;
    e = add32(d, t1);
    d = c;
    c = b;
    b = a;
    a = add32(t1, t2);
  }
  return [a, b, c, d, e, f, g, h];
}

function expandSha256Schedule(words: number[], firstWord = 16): void {
  for (let i = firstWord; i < 64; i++) {
    words[i] = add32(sigma1(words[i - 2]), words[i - 7], sigma0(words[i - 15]), words[i - 16]);
  }
}

function sha256Init(data7: Buffer): number[] {
  const words = new Array<number>(64).fill(0);
  words[14] = ((data7[0] << 16) | (data7[1] << 8) | data7[2]) >>> 0;
  words[15] = data7.readUInt32BE(3);
  for (let i = 16; i < 30; i++) {
    let val = SHA256_SCHEDULE[i - 16] >>> 0;
    if (i - 2 >= 14) {
      const s1 = sigma1(words[i - 2]);
      val = add32(val, i === 16 ? (s1 ^ SHA256_SIGMA1_ADJUSTMENT) >>> 0 : s1);
    }
    if (i - 7 >= 14) {
      val = add32(val, words[i - 7]);
    }
    if (i - 15 >= 14) {
      const s0 = sigma0(words[i - 15]);
      val = add32(val, i === 29 ? (s0 ^ SHA256_SIGMA0_ADJUSTMENT) >>> 0 : s0);
    }
    words[i] = val;
  }
  words[30] = u32(
    (sigma1(words[28]) +
      words[23] +
      sigma0(words[15]) +
      words[14] +
      SHA256_ADJUSTMENT -
      SHA256_ROUND_CONSTANTS[14]) >>>
      0
  );
  expandSha256Schedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, idx) => add32(x, working[idx]));
}

function sha256Digest(data: Buffer): Buffer {
  const length = 57 + data.length;
  const tail = data.subarray(7);
  const padZeroCount = (((55 - length) % 64) + 64) % 64;
  const padded = Buffer.alloc(tail.length + 1 + padZeroCount + 8, 0);
  tail.copy(padded, 0);
  padded[tail.length] = 0x80;
  padded.writeBigUInt64BE(BigInt(length * 8), padded.length - 8);

  let state = sha256Init(data.subarray(0, 7));
  for (let off = 0; off < padded.length; off += 64) {
    const words = new Array<number>(64).fill(0);
    for (let j = 0; j < 16; j++) {
      words[j] = padded.readUInt32BE(off + j * 4);
    }
    expandSha256Schedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((x, idx) => add32(x, working[idx]));
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) {
    out.writeUInt32BE(state[i], i * 4);
  }
  return out;
}

function wordsLe4Even(data: Buffer): number[] {
  const pad = (4 - (data.length % 4)) % 4;
  const padded = pad ? Buffer.concat([data, Buffer.alloc(pad, 0)]) : data;
  if (!padded.length) return [];
  const words: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    words.push(padded.readUInt32LE(i));
  }
  if (words.length % 2 === 1) words.push(0);
  return words;
}

function cs64Digest(data: Buffer, digest: Buffer): [number, number] {
  const keyA = (digest.readUInt32LE(0) | 1) >>> 0;
  const keyB = (digest.readUInt32LE(4) | 1) >>> 0;
  const factors: [number, number] = [mul32(keyA, CS64_FACTOR), mul32(keyB, CS64_FACTOR)];
  const terms: number[] = CS64_COEFFICIENTS.map(([coef], idx) => mul32(coef, factors[idx % 2]));
  const offsets: number[] = CS64_COEFFICIENTS.map(([, off]) => off >>> 0);

  const prefixed = Buffer.concat([Buffer.from([0]), data]);
  const leWords = wordsLe4Even(prefixed);
  for (let idx = 0; idx < leWords.length; idx++) {
    const w = leWords[idx];
    let term = mul32(w, idx % 2 === 0 ? keyA : keyB);
    let offset = mul32(rol16(w), idx % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (idx === 0) {
      term = add32(term, mul32(CS64_ADJUSTMENT0, factors[0]));
      offset = add32(offset, CS64_ADJUSTMENT1);
    }
    terms.push(term);
    offsets.push(offset);
  }

  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;

  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i];
    const y = terms[i + 1];

    let t = rol16(add32(offsets[i], x));
    let q = mul32(t, 0x76f50f34);
    swapAcc = add32(swapAcc, add32(mul32(rol16(q), 0xc3efea97), q));

    t = rol16(add32(offsets[i + 1], y));
    q = mul32(t, 0x1881ce3c);
    swapLast = add32(mul32(rol16(q), 0x35bd1ec9), q);
    swapAcc = add32(swapAcc, swapLast);

    state = add32(mul32(state, keyA), x);
    state = mul32(rol16(state), 0xcf98b111);
    state = mul32(rol16(state), 0x87085b9f);
    state = mul32(rol16(state), 0x12ceb96d);
    state = mul32(rol16(state), 0x257e1d83);
    acc = add32(acc, state);

    t = add32(mul32(state, keyB), y);
    t = mul32(rol16(t), 0xa27416f5);
    t = mul32(rol16(t), 0xd38396ff);
    state = mul32(rol16(mul32(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = add32(acc, state);
  }

  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

export function generateSecMsGecV2(unixTimestamp?: number): string {
  let ticks = unixTimestamp !== undefined ? unixTimestamp : Date.now() / 1000 + clockSkewSeconds;
  ticks += WIN_EPOCH;
  ticks -= ticks % 300;
  const ticks100ns = Math.round(ticks * 1e7);
  const strToHash = Buffer.from(`${ticks100ns}${TRUSTED_CLIENT_TOKEN}`, 'ascii');
  const digest = sha256Digest(strToHash);
  const [cs0, cs1] = cs64Digest(strToHash, digest);
  const csBuf = Buffer.alloc(8);
  csBuf.writeUInt32LE(cs0, 0);
  csBuf.writeUInt32LE(cs1, 4);
  return `${csBuf.toString('hex').toUpperCase()}-${digest.toString('hex').toUpperCase()}`;
}

function maskWsFrame(opcode: number, payload: Buffer): Buffer {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let hdr: Buffer;
  if (len < 126) {
    hdr = Buffer.alloc(6);
    hdr[0] = 0x80 | opcode;
    hdr[1] = 0x80 | len;
    mask.copy(hdr, 2);
  } else if (len < 65536) {
    hdr = Buffer.alloc(8);
    hdr[0] = 0x80 | opcode;
    hdr[1] = 0x80 | 126;
    hdr.writeUInt16BE(len, 2);
    mask.copy(hdr, 4);
  } else {
    hdr = Buffer.alloc(14);
    hdr[0] = 0x80 | opcode;
    hdr[1] = 0x80 | 127;
    hdr.writeBigUInt64BE(BigInt(len), 2);
    mask.copy(hdr, 10);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) {
    masked[i] = payload[i] ^ mask[i & 3];
  }
  return Buffer.concat([hdr, masked]);
}

function formatEdgeVoiceName(shortName: string): string {
  const m = shortName.match(/^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/);
  if (!m) return shortName;
  return `Microsoft Server Speech Text to Speech Voice (${m[1]}-${m[2]}, ${m[3]})`;
}

function edgeDateString(): string {
  const d = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`;
}

function escapeXml(text: string): string {
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const EDGE_NEURAL_VOICES: Record<
  string,
  { voice: string; lang: string; pitch?: string }
> = {
  // Vietnamese neural voices
  'vi-hoaimy': { voice: 'vi-VN-HoaiMyNeural', lang: 'vi-VN', pitch: '+0Hz' },
  'vi-namminh': { voice: 'vi-VN-NamMinhNeural', lang: 'vi-VN', pitch: '+0Hz' },
  'vi-namminh-deep': { voice: 'vi-VN-NamMinhNeural', lang: 'vi-VN', pitch: '-12Hz' },
  'vi-hoaimy-clear': { voice: 'vi-VN-HoaiMyNeural', lang: 'vi-VN', pitch: '+10Hz' },
  // Chinese neural voices
  'zh-yunxi': { voice: 'zh-CN-YunxiNeural', lang: 'zh-CN', pitch: '+0Hz' },
  'zh-xiaoxiao': { voice: 'zh-CN-XiaoxiaoNeural', lang: 'zh-CN', pitch: '+0Hz' },
  'zh-yunjian': { voice: 'zh-CN-YunjianNeural', lang: 'zh-CN', pitch: '+0Hz' },
  'zh-yunyang': { voice: 'zh-CN-YunyangNeural', lang: 'zh-CN', pitch: '+0Hz' },
  'zh-xiaoyi': { voice: 'zh-CN-XiaoyiNeural', lang: 'zh-CN', pitch: '+0Hz' },
  'zh-hsiaochen': { voice: 'zh-TW-HsiaoChenNeural', lang: 'zh-TW', pitch: '+0Hz' },
  'zh-hiugaai': { voice: 'zh-HK-HiuGaaiNeural', lang: 'zh-HK', pitch: '+0Hz' },
};

function synthesizeEdgeOnce(
  hostIp: string,
  voiceName: string,
  pitch: string,
  timeoutMs: number,
  text: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const reqId = crypto.randomUUID().replace(/-/g, '');
    const wsKey = crypto.randomBytes(16).toString('base64');
    const muid = crypto.randomBytes(16).toString('hex').toUpperCase();
    const gec = generateSecMsGecV2();
    const wsPath = `/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&ConnectionId=${reqId}&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;

    const sock = tls.connect(
      {
        host: hostIp,
        port: 443,
        servername: 'speech.platform.bing.com',
        ALPNProtocols: ['http/1.1'],
      },
      () => {
        const handshake = [
          `GET ${wsPath} HTTP/1.1`,
          'Host: speech.platform.bing.com',
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${wsKey}`,
          'Sec-WebSocket-Version: 13',
          'Pragma: no-cache',
          'Cache-Control: no-cache',
          'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
          `User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
          'Accept-Encoding: gzip, deflate, br, zstd',
          'Accept-Language: en-US,en;q=0.9',
          `Cookie: muid=${muid};`,
          '\r\n',
        ].join('\r\n');
        sock.write(handshake);
      }
    );

    let settled = false;
    const finish = (err: Error | null, res?: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sock.destroy();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(res || Buffer.alloc(0));
    };

    const timer = setTimeout(() => {
      finish(new Error('Edge Neural TTS timeout'));
    }, timeoutMs);

    let upgraded = false;
    let turnEnded = false;
    let recvBuf = Buffer.alloc(0);
    const audioChunks: Buffer[] = [];

    sock.on('data', (chunk: Buffer) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);

      if (!upgraded) {
        const sep = recvBuf.indexOf('\r\n\r\n');
        if (sep === -1) return;
        const headerBlock = recvBuf.subarray(0, sep).toString('utf8');
        if (!headerBlock.includes(' 101 ')) {
          const mDate = headerBlock.match(/^Date:\s*(.+)$/im);
          if (mDate) {
            const serverMs = Date.parse(mDate[1].trim());
            if (!Number.isNaN(serverMs)) {
              clockSkewSeconds = (serverMs - Date.now()) / 1000;
            }
          }
          finish(new Error(`Edge WS handshake failed: ${headerBlock.split('\r\n')[0]}`));
          return;
        }
        upgraded = true;
        recvBuf = recvBuf.subarray(sep + 4);

        const ts = edgeDateString();
        const speechCfg =
          `X-Timestamp:${ts}\r\n` +
          'Content-Type:application/json; charset=utf-8\r\n' +
          'Path:speech.config\r\n\r\n' +
          '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n';
        sock.write(maskWsFrame(0x01, Buffer.from(speechCfg, 'utf8')));

        const cleanText = text.normalize('NFC');
        const fullVoiceName = formatEdgeVoiceName(voiceName);
        const ssml =
          `X-RequestId:${reqId}\r\n` +
          'Content-Type:application/ssml+xml\r\n' +
          `X-Timestamp:${ts}Z\r\n` +
          'Path:ssml\r\n\r\n' +
          `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
          `<voice name='${fullVoiceName}'><prosody pitch='${pitch}' rate='+0%' volume='+0%'>${escapeXml(
            cleanText
          )}</prosody></voice></speak>`;
        sock.write(maskWsFrame(0x01, Buffer.from(ssml, 'utf8')));
      }

      while (recvBuf.length >= 2) {
        const opcode = recvBuf[0] & 0x0f;
        const masked = (recvBuf[1] & 0x80) !== 0;
        let payloadLen = recvBuf[1] & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (recvBuf.length < 4) break;
          payloadLen = recvBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (recvBuf.length < 10) break;
          payloadLen = Number(recvBuf.readBigUInt64BE(2));
          offset = 10;
        }

        if (masked) offset += 4;
        if (recvBuf.length < offset + payloadLen) break;

        let payload = recvBuf.subarray(offset, offset + payloadLen);
        if (masked) {
          const maskKey = recvBuf.subarray(offset - 4, offset);
          const unmasked = Buffer.alloc(payloadLen);
          for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ maskKey[i & 3];
          payload = unmasked;
        }
        recvBuf = recvBuf.subarray(offset + payloadLen);

        if (opcode === 0x01) {
          const msg = payload.toString('utf8');
          if (msg.includes('Path:turn.end')) {
            turnEnded = true;
            const out = Buffer.concat(audioChunks);
            if (out.length === 0) {
              finish(new Error('Edge returned 0 audio bytes'));
            } else {
              finish(null, out);
            }
            return;
          }
        } else if (opcode === 0x02 && payload.length >= 2) {
          const hdrLen = payload.readUInt16BE(0);
          if (2 + hdrLen <= payload.length) {
            const hdrStr = payload.subarray(2, 2 + hdrLen).toString('utf8');
            if (hdrStr.includes('Path:audio')) {
              const audioPart = payload.subarray(2 + hdrLen);
              if (audioPart.length > 0) {
                audioChunks.push(Buffer.from(audioPart));
              }
            }
          }
        } else if (opcode === 0x08) {
          const out = Buffer.concat(audioChunks);
          if (turnEnded && out.length > 0) {
            finish(null, out);
          } else {
            finish(new Error('Edge closed WebSocket before turn.end'));
          }
          return;
        } else if (opcode === 0x09) {
          sock.write(maskWsFrame(0x0a, payload));
        }
      }
    });

    sock.on('error', (err) => finish(err));
    sock.on('end', () => {
      const out = Buffer.concat(audioChunks);
      if (turnEnded && out.length > 0) finish(null, out);
      else finish(new Error('Edge socket closed before complete audio'));
    });
  });
}

export async function synthesizeEdgeNeural(voiceKey: string, text: string): Promise<Buffer> {
  const spec = EDGE_NEURAL_VOICES[voiceKey];
  if (!spec) {
    throw new Error(`Unknown Edge neural voice key: ${voiceKey}`);
  }

  const cooldownUntil = langCooldownUntil.get(spec.lang) || 0;
  if (Date.now() < cooldownUntil) {
    throw new Error(`Edge Neural pool ${spec.lang} cooling down`);
  }

  const isVi = spec.lang.startsWith('vi');
  const maxAttempts = 2;
  const timeoutMs = isVi ? 5500 : 8000;
  const pitch = spec.pitch || '+0Hz';

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 220 * attempt));
      }
      const hostIp = await resolveEdgeIpv4();
      return await synthesizeEdgeOnce(hostIp, spec.voice, pitch, timeoutMs, text);
    } catch (err) {
      lastErr = err;
    }
  }

  if (isVi) {
    // Cool down 35s if Microsoft's vi-VN Edge pool is temporarily throttling so subsequent sentences play in <250ms
    langCooldownUntil.set(spec.lang, Date.now() + 35_000);
  }
  throw lastErr instanceof Error ? lastErr : new Error('Edge Neural TTS failed after retries');
}

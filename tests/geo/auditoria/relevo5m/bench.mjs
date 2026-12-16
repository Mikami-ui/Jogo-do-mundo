import { fineResidual, fineAt } from '/home/user/Jogo-do-mundo/src/relief.js';
const raw = Float32Array.from({ length: 65536 }, (_, k) => 1000 + Math.sin(k) * 50);
for (const n of [512, 1024]) {
  const f = Float32Array.from({ length: n * n }, (_, k) => 1000 + Math.cos(k) * 50);
  let R; const t0 = performance.now(); for (let r = 0; r < 10; r++) R = fineResidual(f, raw); const tr = (performance.now() - t0) / 10;
  const t1 = performance.now(); let s = 0; for (let k = 0; k < 1e6; k++) s += fineAt(R, (k % 255) + 0.3, ((k >> 8) % 255) + 0.7); const ta = (performance.now() - t1);
  // montar a partir de 4 filhos (cópia)
  const t2 = performance.now(); for (let r = 0; r < 10; r++) { const g = new Float32Array(n * n); if (n === 1024) for (let q = 0; q < 4; q++) for (let j = 0; j < 512; j++) g.set(f.subarray(j * 512, j * 512 + 512), (q >> 1) * 524288 + (q & 1) * 512 + j * 1024); } const tm = (performance.now() - t2) / 10;
  console.log(JSON.stringify({ n, residuoMs: +tr.toFixed(1), residuoMB: R.byteLength / 1048576, fineAt_1e6_ms: +ta.toFixed(0), montarMs: +tm.toFixed(1), temporarioMB: (n * n * 4) / 1048576 }));
}

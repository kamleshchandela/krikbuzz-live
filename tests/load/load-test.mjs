import WebSocket from 'ws';

const BASE_HTTP = process.env.TARGET_HTTP || 'http://127.0.0.1:3000';
const BASE_WS = process.env.TARGET_WS || BASE_HTTP.replace(/^http/, 'ws');
const CLIENT_COUNT = Number(process.env.CLIENTS || 50);
const WAIT_BALLS = Number(process.env.BALLS || 5);
const MATCH_ID = process.env.MATCH_ID || 'demo';

async function main() {
  const snapRes = await fetch(`${BASE_HTTP}/api/matches/${MATCH_ID}`);
  if (!snapRes.ok) {
    throw new Error(`Failed to fetch match snapshot: ${snapRes.status}`);
  }
  const snap = await snapRes.json();
  const startSeq = snap.match.lastSeq;
  console.log(`Starting ${CLIENT_COUNT}-client load test on ${MATCH_ID} from seq=${startSeq}`);

  const arrivalTimes = new Map(); // seq -> number[]
  const clientSeqs = Array.from({ length: CLIENT_COUNT }, () => []);
  const sockets = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(`${BASE_WS}/ws?matchId=${MATCH_ID}&since=${startSeq}`);
        sockets.push(ws);

        ws.on('open', () => resolve());
        ws.on('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong' }));
            return;
          }
          if (msg.type === 'ball' && msg.seq > startSeq) {
            const now = Date.now();
            clientSeqs[idx].push(msg.seq);
            const list = arrivalTimes.get(msg.seq) ?? [];
            list.push(now);
            arrivalTimes.set(msg.seq, list);
          }
        });
      });
    }),
  );

  // Wait until target seqs arrive across all clients or timeout
  const targetSeq = startSeq + WAIT_BALLS;
  const deadline = Date.now() + WAIT_BALLS * 4000 + 10_000;
  while (Date.now() < deadline) {
    const done = clientSeqs.every((seqs) => seqs.includes(targetSeq));
    if (done) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  for (const ws of sockets) ws.close();

  // Compute fan-out spread per seq (max arrival - min arrival across 50 clients)
  const fanoutSpreads = [];
  for (let seq = startSeq + 1; seq <= targetSeq; seq += 1) {
    const times = arrivalTimes.get(seq) ?? [];
    if (times.length !== CLIENT_COUNT) {
      throw new Error(`Seq ${seq} reached only ${times.length}/${CLIENT_COUNT} clients`);
    }
    const minT = Math.min(...times);
    for (const t of times) {
      fanoutSpreads.push(t - minT);
    }
  }

  fanoutSpreads.sort((a, b) => a - b);
  const p95 = fanoutSpreads[Math.floor(fanoutSpreads.length * 0.95)] ?? 0;
  const max = fanoutSpreads[fanoutSpreads.length - 1] ?? 0;

  // Verify every client received contiguous unique seqs
  for (let i = 0; i < CLIENT_COUNT; i += 1) {
    const seqs = clientSeqs[i].filter((s) => s <= targetSeq);
    for (let k = 0; k < WAIT_BALLS; k += 1) {
      if (seqs[k] !== startSeq + 1 + k) {
        throw new Error(`Client ${i} sequence mismatch at index ${k}: got ${seqs[k]}`);
      }
    }
  }

  console.log(
    JSON.stringify({
      clients: CLIENT_COUNT,
      ballsChecked: WAIT_BALLS,
      fanoutP95Ms: p95,
      fanoutMaxMs: max,
      missedOrDuplicate: 0,
    }),
  );

  if (p95 >= 500 || max >= 1000) {
    throw new Error(`Latency target missed: p95=${p95}ms, max=${max}ms`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

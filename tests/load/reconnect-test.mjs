import WebSocket from 'ws';

const BASE_HTTP = process.env.TARGET_HTTP || 'http://127.0.0.1:3000';
const BASE_WS = process.env.TARGET_WS || BASE_HTTP.replace(/^http/, 'ws');
const DISCONNECT_MS = Number(process.env.DISCONNECT_MS || 20000);
const MATCH_ID = process.env.MATCH_ID || 'demo';

async function main() {
  const received = [];
  let lastSeq = 0;

  // Connect phase 1: receive at least 2 live balls
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE_WS}/ws?matchId=${MATCH_ID}`);
    const timer = setTimeout(() => reject(new Error('Phase 1 timeout')), 15000);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }
      if (msg.type === 'ball') {
        received.push(msg.seq);
        lastSeq = msg.seq;
        if (received.length >= 2) {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      }
    });
    ws.on('error', reject);
  });

  console.log(`Phase 1 complete at seq=${lastSeq}. Disconnecting for ${DISCONNECT_MS}ms...`);
  await new Promise((r) => setTimeout(r, DISCONNECT_MS));

  // Connect phase 2: reconnect with since=lastSeq and receive missed balls + 2 live balls
  const replayed = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE_WS}/ws?matchId=${MATCH_ID}&since=${lastSeq}`);
    const timer = setTimeout(() => reject(new Error('Phase 2 timeout')), 15000);
    let targetAfterLive = null;

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }
      if (msg.type === 'snapshot') {
        targetAfterLive = msg.latestSeq + 2;
      }
      if (msg.type === 'ball') {
        replayed.push(msg.seq);
        if (targetAfterLive !== null && msg.seq >= targetAfterLive) {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      }
    });
    ws.on('error', reject);
  });

  // Verify exact contiguous ascending sequence from lastSeq + 1
  for (let i = 0; i < replayed.length; i += 1) {
    const expected = lastSeq + 1 + i;
    if (replayed[i] !== expected) {
      throw new Error(`Gap or duplicate at index ${i}: expected ${expected}, got ${replayed[i]}`);
    }
  }

  console.log(
    JSON.stringify({
      disconnectedMs: DISCONNECT_MS,
      lastSeqBeforeDisconnect: lastSeq,
      replayedAndLiveCount: replayed.length,
      firstReplayedSeq: replayed[0],
      lastSeqReceived: replayed[replayed.length - 1],
      missedOrDuplicate: 0,
    }),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

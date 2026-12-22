import WebSocket from 'ws';

const WS_A = process.env.WS_A || 'ws://127.0.0.1:3001';
const WS_B = process.env.WS_B || 'ws://127.0.0.1:3002';
const HTTP_A = process.env.HTTP_A || 'http://127.0.0.1:3001';

async function main() {
  const email = `scale-${Date.now()}@example.com`;
  const signup = await fetch(`${HTTP_A}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!', name: 'ScaleFan' }),
  });
  const { token } = await signup.json();

  const seenBallsA = new Set();
  const seenBallsB = new Set();
  let chatSeenOnB = false;
  const chatText = `multi-instance-ping-${Date.now()}`;

  await Promise.all([
    new Promise((resolve, reject) => {
      const wsA = new WebSocket(`${WS_A}/ws?matchId=demo`);
      const wsB = new WebSocket(`${WS_B}/ws?matchId=demo`);
      const timer = setTimeout(() => {
        wsA.close();
        wsB.close();
        reject(new Error('Multi-instance Redis fan-out timeout'));
      }, 15000);

      const maybeFinish = () => {
        const sharedBalls = [...seenBallsA].filter((s) => seenBallsB.has(s));
        if (sharedBalls.length >= 2 && chatSeenOnB) {
          clearTimeout(timer);
          wsA.close();
          wsB.close();
          console.log(
            JSON.stringify({ sharedBalls: sharedBalls.length, chatSeenOnB: true }),
          );
          resolve();
        }
      };

      wsA.on('message', (raw) => {
        const m = JSON.parse(raw.toString());
        if (m.type === 'ball') {
          seenBallsA.add(m.seq);
          maybeFinish();
        }
      });

      wsB.on('open', async () => {
        await fetch(`${HTTP_A}/api/matches/demo/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text: chatText }),
        });
      });

      wsB.on('message', (raw) => {
        const m = JSON.parse(raw.toString());
        if (m.type === 'ball') seenBallsB.add(m.seq);
        if (m.type === 'chat' && m.message?.text === chatText) {
          chatSeenOnB = true;
        }
        maybeFinish();
      });

      wsA.on('error', reject);
      wsB.on('error', reject);
    }),
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

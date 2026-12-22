# API & WebSocket Contract

Base path: `/api`. Authenticated routes require `Authorization: Bearer <token>`.

Error format:
```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human readable explanation"
  }
}
```

## REST Endpoints

| Method & Path | Auth | Request | Response |
|---|---|---|---|
| `GET /api/health` | none | - | `200 { "status": "ok" }` |
| `POST /api/auth/signup` | none | `{ email, password, name }` | `201 { token, user }` (always `role: "fan"`) |
| `POST /api/auth/login` | none | `{ email, password }` | `200 { token, user }` |
| `GET /api/auth/me` | `fan` | - | `200 { user }` |
| `GET /api/matches` | none | - | `200 { matches: MatchSummary[] }` |
| `GET /api/matches/:id` | none | - | `200 { match, score, scorecard, openWindow, lockedWindow }` |
| `GET /api/matches/:id/balls?since=seq` | none | query `since >= 0` | `200 { balls: BallEvent[], latestSeq }` (max 5000) |
| `POST /api/matches/:id/predictions` | `fan` | `{ innings, over, bucket }` | `201 { prediction }` (`409` if locked or duplicate) |
| `GET /api/matches/:id/predictions/me` | `fan` | - | `200 { predictions: PredictionRecord[] }` |
| `GET /api/matches/:id/leaderboard` | optional | - | `200 { entries: LeaderboardEntry[], myEntry }` |
| `GET /api/matches/:id/chat?before=id` | none | query `before > 0` | `200 { messages: ChatMessage[] }` |
| `POST /api/matches/:id/chat` | `fan` | `{ text }` | `201 { message }` (`422` blocked, `429` rate limit) |
| `POST /api/matches/:id/ask` | `fan` | `{ question }` | `200 { answer, grounded, intent }` |
| `POST /api/matches/:id/simulate` | `admin` | `{ count?: 1..36 }` | `200 { balls, latestSeq }` |
| `GET /api/push/vapid-public-key` | none | - | `200 { publicKey }` |
| `POST /api/push/subscribe` | `fan` | `{ endpoint, keys }` | `201 { subscribed: true }` |
| `DELETE /api/push/subscribe` | `fan` | `{ endpoint }` | `200 { unsubscribed: true }` |

### `matches` array item shape (`MatchSummary`)
```json
{
  "id": "demo",
  "title": "Bengaluru Blaze vs Mumbai Mariners",
  "status": "live",
  "cycle": 1,
  "innings": 1,
  "lastSeq": 42,
  "teamA": { "id": "blz", "name": "Bengaluru Blaze", "shortName": "BLZ", "color": "#FFB020", "players": [] },
  "teamB": { "id": "mar", "name": "Mumbai Mariners", "shortName": "MAR", "color": "#38BDF8", "players": [] },
  "currentScore": {
    "runs": 58,
    "wickets": 2,
    "overs": "6.4",
    "runRate": 8.7,
    "target": null,
    "requiredRunRate": null,
    "battingTeamId": "blz",
    "bowlingTeamId": "mar",
    "freeHit": false,
    "strikerId": "p3",
    "nonStrikerId": "p4",
    "bowlerId": "q7",
    "resultText": null
  }
}
```

### `entries` array item shape (`LeaderboardEntry`)
```json
{
  "rank": 1,
  "userId": "uuid",
  "name": "Aarav",
  "points": 23,
  "correct": 2,
  "total": 3
}
```

## WebSocket `/ws?matchId=<id>&since=<seq>`
Server message `type` values: `snapshot`, `ball`, `commentary`, `chat`, `leaderboard`, `window`, `presence`, `summary`, `ping` (client replies `{"type":"pong"}`).

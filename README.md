# 🏏 Krikbuzz Live

**A real-time cricket match centre with an automated T10 simulator, interactive fan features and AI-powered match insights.**

[Live application](https://krikbuzz-live-phi-six.vercel.app/) · [API health check](https://3-83-205-79.sslip.io/api/health) · [Architecture](ARCHITECTURE.md)

## About Krikbuzz Live

The idea was to build a cricket experience that keeps running even when nobody is watching. A simulated match progresses automatically, delivery by delivery. Fans can follow the scoreboard, predict upcoming overs, compete for points and interact with the match.

The important part is that all fans see the same recorded deliveries. If a fan loses their connection, the server can replay the balls they missed. AI adds commentary, answers questions, moderates chat and summarizes completed innings, but it does not control the match score.

Built for the India AI Open Full-Stack Developer challenge. The cricket matches are simulated; the application does not use an external live cricket feed.

## 🚀 Features

| Feature                       | Status         | What it does                                                                                  |
| ----------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| Live match simulation         | ✅ Implemented | Continuously runs T10 matches with legal deliveries, extras, wickets and innings transitions. |
| Live scoreboard and scorecard | ✅ Implemented | Displays scores, batting, bowling, run rates, targets and chase information.                  |
| Ball-by-ball feed             | ✅ Implemented | Streams deliveries over WebSockets and attaches AI commentary when available.                 |
| Reconnection and replay       | ✅ Implemented | Recovers missed deliveries using sequence numbers.                                            |
| Next-over predictions         | ✅ Implemented | Accepts one prediction per fan per open over and awards points on completion.                 |
| Leaderboard                   | ✅ Implemented | Ranks fans by their recorded prediction points.                                               |
| Fan chat                      | ✅ Implemented | Provides cycle-specific chat, AI moderation and rate limiting.                                |
| Ask Match                     | ✅ Implemented | Answers questions using recorded match statistics.                                            |
| Innings highlights            | ✅ Implemented | Generates three highlights per completed innings and stores them for later viewing.           |
| Match history                 | ✅ Implemented | Shows the latest 10 completed match cycles with scorecards and available highlights.          |
| Authentication                | ✅ Implemented | Supports signup, login and role-based authorization.                                          |
| Mobile-first interface        | ✅ Implemented | Provides a responsive match centre for desktop and mobile.                                    |

## 🏗️ Architecture at a Glance

```mermaid
flowchart LR
    F[Fan browser] --> V[React on Vercel]
    F <-->|HTTPS and WSS| N[Nginx on AWS EC2]
    N <--> B[Express and WebSocket server]
    S[T10 simulator] --> B
    B <--> D[(Neon PostgreSQL)]
    B --> A[AI provider]
    A --> M[Amazon Bedrock]
    A -. Alternative .-> G[Google Gemini]
```

The backend stores each delivery before broadcasting it. Match progression, scoring and prediction points are deterministic; AI generation takes place separately.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the detailed data model, replay design and trade-offs.

## ⚙️ How a Match Works

### Match lifecycle

- Each innings allows up to 10 overs, six legal balls per over and 10 wickets.
- Wides add extras but do not consume a legal ball.
- The simulator handles strike rotation, bowling rotation and batsman replacement.
- The second innings ends early if the chasing team reaches its target.
- A new match starts automatically after the previous match finishes.

The public match slug is `demo`. Its internal cycle number and ball sequence continue increasing across matches. Displayed match numbers wrap from 100 back to 1, without resetting the underlying identifiers. The history view retains the latest 10 completed cycles on screen.

### Predictions and scoring

Fans predict runs in an upcoming over using one of three buckets:

| Prediction | Points rule               |
| ---------- | ------------------------- |
| 0–5 runs   | Exact bucket: 10 points   |
| 6–10 runs  | Adjacent bucket: 3 points |
| 11+ runs   | Otherwise: 0 points       |

The window opens before the over starts and locks on its first delivery. Database constraints and transactions prevent duplicate submissions and keep prediction scoring consistent with the recorded deliveries. Unplayed prediction windows are cancelled when an innings ends.

### Reliable live delivery

Each delivery has an increasing sequence number. The client reconnects with its last received sequence; the server replays missed balls and then resumes live updates. Heartbeats, bounded queues, backpressure handling and automatic reconnection help keep the feed reliable.

## 🤖 AI Integration

The deployed application uses **Amazon Bedrock — Nova 2 Lite**. Google Gemini remains available as a configurable alternative.

| Use case           | Context                                           | Behaviour                                                                                           |
| ------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Ball commentary    | Recorded runs, extras, wickets, batter and bowler | Generates a short line after the ball is saved; stores and broadcasts it independently.             |
| Ask Match          | Current match statistics and the fan's question   | Answers from the provided cricket data and is instructed not to invent facts or guarantee outcomes. |
| Chat moderation    | Submitted fan message                             | Classifies the message before saving or broadcasting it. Harmful messages are rejected.             |
| Innings highlights | Completed innings statistics                      | Generates and persists three short highlights.                                                      |

A recovery service reclaims stale pending commentary records. A unique record per delivery prevents duplicate commentary records during recovery. AI is separate from the main scoring path, so an inference error does not invalidate the recorded ball.

The recorded statistics are authoritative. Generated text is validated where applicable, but natural-language output is not guaranteed to be free of mistakes.

### AI Usage Log

| AI use during development      | What it helped with                                                                                    | How it was checked                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| ChatGPT — planning             | Requirement breakdown, API design and architecture decisions                                           | Compared suggestions with the brief.                                           |
| ChatGPT — coding and debugging | Code suggestions, WebSocket synchronization, transaction handling, React components and AI integration | Applied and tested changes locally.                                            |
| ChatGPT — testing              | Test commands and concurrent request scenarios                                                         | Ran tests against the actual backend and database.                             |
| ChatGPT — deployment           | EC2, IAM, Nginx, PM2 and Vercel guidance                                                               | Executed deployment and verified the live system.                              |
| ChatGPT — documentation        | README and architecture documentation                                                                  | Reviewed against the implementation and observed test results.                 |
| Google Gemini                  | Initial runtime AI integration                                                                         | Tested AI features during development.                                         |
| Amazon Bedrock                 | Current runtime AI provider for all four features                                                      | Tested actual responses, database persistence and the deployed Ask Match flow. |

The application was developed with AI assistance. Match rules, prediction points, authorization and sequence handling are application logic, not model decisions.

## 🛠️ Tech Stack

| Area            | Technology                                  |
| --------------- | ------------------------------------------- |
| Frontend        | React, Vite, CSS, Lucide React              |
| Backend         | Node.js, Express                            |
| Real-time       | WebSockets using `ws`                       |
| Database        | Neon PostgreSQL, Prisma                     |
| Authentication  | JWT, bcryptjs                               |
| AI              | Amazon Bedrock (Nova 2 Lite), Google Gemini |
| Deployment      | AWS EC2, Vercel, PM2, Nginx, Let's Encrypt  |
| Version control | Git, GitHub                                 |

## 📂 Project Structure

```text
Krikbuzz-Live/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   ├── schema.prisma
│   │   └── seed.js
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.js
│   ├── test/
│   │   └── websocket-load-test.js
│   ├── .env.example
│   ├── prisma7.config.ts
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── config/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── App.css
│   ├── .env.example
│   └── package.json
├── ARCHITECTURE.md
└── README.md
```

## 🔌 API Reference

Local base URL: `http://localhost:5000`

Production base URL: `https://3-83-205-79.sslip.io`

| Method | Endpoint                                      | Access / purpose            |
| ------ | --------------------------------------------- | --------------------------- |
| GET    | `/api/health`                                 | Health check                |
| POST   | `/api/auth/signup`                            | Fan signup                  |
| POST   | `/api/auth/login`                             | Login                       |
| GET    | `/api/matches`                                | Match discovery             |
| GET    | `/api/matches/:id/balls?since=0`              | Delivery history and replay |
| GET    | `/api/matches/:id/history`                    | Completed match history     |
| GET    | `/api/matches/:id/history/:cycleNumber`       | Historical scorecard        |
| GET    | `/api/matches/:id/innings/:inningsId/summary` | AI innings highlights       |
| GET    | `/api/matches/:id/predictions/window`         | Next prediction window      |
| POST   | `/api/matches/:id/predictions`                | Authenticated fan           |
| GET    | `/api/matches/:id/leaderboard`                | Leaderboard                 |
| GET    | `/api/matches/:id/chat`                       | Current-cycle chat history  |
| POST   | `/api/matches/:id/chat`                       | Authenticated fan           |
| POST   | `/api/matches/:id/ask`                        | Ask Match                   |
| POST   | `/api/matches/:id/simulate`                   | Admin only                  |

The demo slug `demo` can be used as the match identifier.

Authentication returns a token and a user object. Protected routes use `Authorization: Bearer <token>`.

Example prediction body:

```json
{
  "innings": 2,
  "over": 3,
  "bucket": "6-10"
}
```

The API uses a zero-based over number; submit against the currently open prediction window.

Example Ask Match body:

```json
{
  "question": "Who is the top scorer in the current innings?"
}
```

The response contains an `answer` string. Chat requests use the body `{"text":"Great batting!"}`.

### WebSocket API

```text
ws://localhost:5000/ws?matchId=demo&since=0
wss://3-83-205-79.sslip.io/ws?matchId=demo&since=0
```

Event types: `ball`, `commentary` and `chat`. A ball event includes `type`, `seq`, `sentAt` and `ball`. Reconnect using the last received contiguous ball sequence as `since`.

## 💻 Local Setup

### Prerequisites

Node.js 22, npm, Git, PostgreSQL (or Neon), and access to Bedrock or Gemini.

```bash
git clone https://github.com/ItsTechUtsav/Krikbuzz-Live.git
cd Krikbuzz-Live
```

### 1. Backend

```bash
cd backend
npm ci
cp .env.example .env
```

On Windows PowerShell, `Copy-Item .env.example .env` also works.

Configure [backend/.env.example](backend/.env.example) in the local `.env` file:

```dotenv
PORT=5000
DATABASE_URL=your_postgresql_connection_string
DIRECT_URL=your_direct_postgresql_connection_string
JWT_SECRET=replace_with_a_long_random_secret
FRONTEND_URL=http://localhost:5173

AI_PROVIDER=bedrock
AWS_REGION=us-east-1
BEDROCK_MODEL_ID=us.amazon.nova-2-lite-v1:0
```

Use valid database connection strings with TLS verification. For local Bedrock access, configure an authorized AWS CLI profile or another supported AWS SDK credential source. EC2 uses an attached IAM role.

To use Gemini instead:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Select a model available to your account.

Prepare the database and start the backend:

```bash
npx prisma generate --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
node prisma/seed.js
npm run dev
```

The seed creates the demo match and first innings if missing. The automatic simulator starts with the backend.

Verify `http://localhost:5000/api/health` returns `{"status":"ok"}`.

### 2. Frontend

Open another terminal at the repository root:

```bash
cd frontend
npm ci
cp .env.example .env
```

Configure [frontend/.env.example](frontend/.env.example):

```dotenv
VITE_API_BASE_URL=http://localhost:5000
```

The base URL should not include `/api`. The WebSocket URL is derived from it.

```bash
npm run dev
```

Open `http://localhost:5173`.

Production build and lint:

```bash
npm run build
npm run lint
```

## 🔑 Test Logins

The following **public demonstration account** was created and its signup/login verified against the deployed application on 27 December 2026.

| Role | Email                   | Password          |
| ---- | ----------------------- | ----------------- |
| FAN  | `demo@krikbuzz.example` | `KrikbuzzDemo@27` |

This is a disposable, non-privileged evaluator account, deliberately provided for testing. It is not an admin or personal account.

Guests can view the match, history, leaderboard, chat and Ask Match without login. Fans can also register a new account. Administrative operations require the separate ADMIN role; admin credentials are not published.

## 🧪 Testing and Validation

### Real-time delivery

| Metric                 | Synchronized local test | Production WSS test |
| ---------------------- | ----------------------: | ------------------: |
| Clients                |                      50 |                  50 |
| Live balls per client  |                      10 |                  10 |
| Total deliveries       |                     500 |                 500 |
| Maximum fan-out spread |                   10 ms |               40 ms |
| Sequence gaps          |                       0 |                   0 |
| Duplicate deliveries   |                       0 |                   0 |
| Result                 |                    PASS |                PASS |

The production test on 27 December 2026 used the deployed secure WebSocket URL. Clients synchronized before measurement. Fan-out spread measures the difference between the earliest and latest receipt of a given ball among clients on the test machine; it is not an absolute internet-latency measurement.

The local test also reported 1.22 ms average and 3 ms maximum broadcast-to-receipt latency.

### Recovery and feature checks

- **Reconnect and replay:** a 15-second local interruption caused six missed balls; all six were recovered, followed by three live balls with no gaps or duplicates.
- **Predictions:** duplicate concurrent submissions, locking, point calculation and leaderboard totals were checked against database records.
- **AI:** representative commentary, chat moderation, grounded match questions, stored innings summaries and stale-commentary recovery were tested.
- **Match history:** display-number wraparound and current-cycle chat isolation were verified.
- **Production:** API health, match progression, evaluator authentication, prediction window, leaderboard, history, Ask Match and rejection of a fan's admin request (HTTP 403) were verified.
- **Browser:** final incognito walkthrough verified the live UI, commentary, fan features, historical highlights and recovery after a connection interruption.
- **Frontend:** the project built successfully using Vite.

Run the included local WebSocket test utility from `backend/` with the simulator running:

```bash
node test/websocket-load-test.js
```

The synchronized local and production benchmarks above used separate development test commands. These results describe the tested workload, not a guarantee of performance at every network location or at arbitrary scale.

## ☁️ Deployment and Security

The Vercel project builds from the `frontend/` directory. Its `VITE_API_BASE_URL` points to the production HTTPS API.

The Express backend runs continuously on AWS EC2 using one PM2 process. Nginx forwards HTTP requests and WebSocket upgrades, with TLS provided by Let's Encrypt. Neon stores the match data. The AWS SDK uses an EC2 IAM role for model invocation.

Passwords are hashed using bcryptjs; JWT checks protect authenticated requests; role checks restrict admin operations. Chat has a five-request-per-ten-second per-user limit and AI moderation. Sensitive connection strings, JWT secrets and AWS credentials stay outside source control. An initial Git history check found no matching common credential patterns or tracked private environment/key files; the evaluator login above is intentionally public.

## 🔮 What's Next

- Redis Pub/Sub to distribute live events across multiple backend instances.
- Separate simulator and AI workers for independent scaling.
- Bounded replay caches and a historical data retention strategy.
- Monitoring of delivery lag, reconnects, database growth and AI usage.

The current system has been tested with 50 synchronized clients. Scaling to 100,000 fans would require the architectural changes described in [ARCHITECTURE.md](ARCHITECTURE.md).

## Developer

**Utsav Sharma** · [GitHub](https://github.com/ItsTechUtsav)

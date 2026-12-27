# Krikbuzz Live — Architecture

[Project README](README.md)

## 1. System Overview

Krikbuzz Live has three main responsibilities: maintaining correct match state, distributing live events and adding AI-assisted fan features. The key design choice is to keep those responsibilities separate enough that slow AI inference does not determine the pace or correctness of the scoreboard.

```mermaid
flowchart TD
    F[Fans - React UI on Vercel] <-->|HTTPS / WSS| N[Nginx - TLS reverse proxy]

    subgraph EC2["AWS EC2 - one Node.js process managed by PM2"]
        N <--> API[Express REST API]
        N <--> WS[WebSocket hub]
        SIM[Automatic T10 simulator] --> BALL[Ball and match lifecycle service]
        API --> AUTH[Authentication / authorization]
        API --> PRED[Predictions / leaderboard]
        API --> CHAT[Fan chat]
        API --> STATS[Match statistics / history]
        API --> ASK[Ask Match]
        ASK --> STATS
        BALL --> WS
        BALL --> JOB[Async commentary / innings highlights]
        REC[Commentary recovery] --> JOB
        CHAT --> WS
        JOB --> WS
    end

    AUTH --> DB[(Neon PostgreSQL)]
    PRED --> DB
    CHAT --> DB
    STATS --> DB
    BALL --> DB
    JOB --> DB

    CHAT --> AI[AI provider adapter]
    ASK --> AI
    JOB --> AI
    AI --> BR[Amazon Bedrock - Nova 2 Lite]
    AI -. Configurable alternative .-> GEM[Google Gemini]
```

| Layer                 | Responsibility                                                                          |
| --------------------- | --------------------------------------------------------------------------------------- |
| React                 | Presents scores, scorecards and fan interactions; tracks sequence and connection state. |
| Express               | REST contract, validation, authentication and business logic.                           |
| WebSocket hub         | Live broadcast, ordered replay and connection management.                               |
| Simulator             | Generates delivery outcomes and advances match state.                                   |
| PostgreSQL and Prisma | Durable data, relations, constraints and transactions.                                  |
| AI adapter            | Model invocation for commentary, questions, moderation and highlights.                  |
| Nginx / PM2           | Secure public routing and process lifecycle.                                            |

The frontend is deployed on Vercel and the persistent backend is deployed on EC2. This avoids relying on a short-lived serverless request to keep the simulator or long-lived connections active.

## 2. Data Model

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    USER ||--o{ CHAT_MESSAGE : sends
    MATCH ||--o{ INNINGS : contains
    MATCH ||--o{ BALL : records
    MATCH ||--o{ PREDICTION : receives
    MATCH ||--o{ CHAT_MESSAGE : contains
    INNINGS ||--o{ BALL : contains
    INNINGS ||--o{ OVER_STATE : tracks
    INNINGS ||--o{ PREDICTION : receives
    OVER_STATE ||--o{ PREDICTION : resolves
    BALL ||--o| BALL_COMMENTARY : has
    INNINGS ||--o| INNINGS_SUMMARY : has
```

| Prisma model   | Important fields / constraints                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| User           | `id`, unique `email`, `passwordHash`, `role`.                                                                    |
| Match          | `id`, unique `slug`, teams, `currentInnings`, `cycleNumber`, status.                                             |
| Innings        | `matchId`, `cycleNumber`, `inningsNumber`, teams, status; unique match/cycle/innings combination.                |
| Ball           | `matchId`, `inningsId`, `seq`, runs, extras, wickets, player data, `isLegal`; unique match/sequence combination. |
| OverState      | `inningsId`, `overNumber`, status; one lifecycle record per innings/over.                                        |
| Prediction     | `userId`, `matchId`, `inningsId`, `overNumber`, bucket, points; one prediction per user/innings/over.            |
| ChatMessage    | `userId`, `matchId`, `cycleNumber`, text, creation time; cycle-specific retrieval.                               |
| BallCommentary | Unique `ballId`, commentary, generation status and failure reason.                                               |
| InningsSummary | Unique `inningsId`, highlights array, generation status and failure reason.                                      |

The ER diagram is a logical view. The authoritative field definitions and constraints are in [prisma/schema.prisma](backend/prisma/schema.prisma).

The application derives scorecards and leaderboard rankings from persisted records rather than creating independent sources of truth for those totals.

## 3. Match Simulation and Transaction Boundary

The public slug `demo` identifies one continually running match record. Individual games are separated by a monotonically increasing cycle number.

```mermaid
flowchart TD
    A[Generate weighted delivery] --> B[Start transaction and lock match state]
    B --> C[Record ball and update match / over state]
    C --> D[Resolve predictions and innings transitions]
    D --> E[Commit transaction]
    E --> F[Broadcast ball]
    E --> G[Generate commentary asynchronously]
    E --> H{Innings completed?}
    H -->|Yes| I[Generate innings summary]
    G --> J[Store and broadcast commentary]
    I --> K[Store highlights]
```

The simulator handles legal balls, wides, runs, wickets, strike and bowler rotation. It ends an innings after 60 legal deliveries, 10 wickets or a successful chase. The next match starts automatically.

The automatic simulator runs sequentially, avoiding overlapping scheduled ball generation. Transient database failures are retried with bounded backoff. Database transactions coordinate match state and prediction scoring. External AI requests run after the ball is persisted.

The displayed match number is a presentation concern:

```text
displayNumber = ((cycleNumber - 1) % 100) + 1
```

For example, real cycles 99, 100, 101 display as 99, 100, 1. The stored cycle and ball sequence never reset during ordinary simulation. The UI displays the latest 10 completed matches; underlying history remains stored.

## 4. Reliable WebSocket Delivery

A client connects with:

```text
/ws?matchId=demo&since=<last_received_sequence>
```

The server registers the client, establishes a replay high-water mark and retrieves missed deliveries in ordered batches. New live balls arriving during replay are queued.

```mermaid
sequenceDiagram
    participant F as Fan
    participant W as WebSocket Server
    participant D as PostgreSQL
    participant S as Simulator

    F->>W: Connect with since=105
    Note over W: Register client and queue new live events
    W->>D: Read latest persisted sequence H
    W->>D: Fetch missed deliveries through H
    S->>D: Commit new ball
    S->>W: Broadcast new ball
    D-->>W: Return ordered replay batches
    W-->>F: Replay missed balls
    Note over W: Flush queued balls newer than H
    W-->>F: Resume live delivery
```

The React client keeps its last contiguous sequence number, ignores duplicates and reconnects if it detects a gap. The server uses heartbeat checks, bounded replay queues and slow-client backpressure handling.

Ball sequence replay is the primary reliability guarantee being tested. Chat and commentary are separate events, with persisted history available through REST; they do not share the ball stream's replay guarantees.

## 5. Predictions and Fan Chat

### Prediction lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> LOCKED: First delivery
    LOCKED --> COMPLETED: Over or innings ends
    OPEN --> CANCELLED: Innings ends before over starts
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Requests validate the authenticated fan, innings, over and bucket. Row locks and a unique constraint protect against simultaneous submissions and delivery processing.

At over completion, the recorded total determines the actual bucket. Exact predictions earn 10 points, adjacent buckets earn 3, and other outcomes earn 0. The leaderboard aggregates awarded points across the demo cycles.

### Chat

Chat is scoped to the current actual cycle, not the wrapping display number. The backend rate-limits requests, moderates the text, verifies the cycle, persists approved messages and broadcasts them. The client filters current-cycle messages and loads recent history on reconnect.

The rate limiter is in memory and applies per authenticated user within one backend process.

## 6. AI Pipeline

| Feature    | Input                                      | Output and persistence                                        |
| ---------- | ------------------------------------------ | ------------------------------------------------------------- |
| Commentary | Stored delivery outcome                    | Short text stored in BallCommentary and separately broadcast. |
| Ask Match  | Fan question and computed match statistics | Grounded answer returned through the REST API.                |
| Moderation | Fan text                                   | Validated allow/block decision before storage.                |
| Highlights | Completed innings statistics               | Three short strings stored in InningsSummary.                 |

The adapter selects Bedrock or Gemini through `AI_PROVIDER`. The deployment uses the Bedrock Converse API with Nova 2 Lite and instance-role credentials.

Commentary and summary records track generation status using PENDING, COMPLETED and FAILED. The recovery service periodically reclaims stale pending commentary records using the existing unique ball record. This is background processing in the current service, not a distributed worker system. Failed AI content does not change match scores.

## 7. Security

- bcrypt password hashing and JWT authentication.
- Server-side FAN and ADMIN authorization checks.
- API request validation, uniqueness constraints and database transactions.
- AI chat moderation and a five-request-per-ten-second per-user chat limit.
- Cycle-specific chat history.
- Configured REST CORS origin, HTTPS and WSS.
- AWS IAM instance role for Bedrock; database and JWT secrets stored in backend environment variables.

The evaluator's published fan login has no administrative rights.

## 8. Design Trade-offs

| Decision                        | Reason                                                    | Trade-off                                                                          |
| ------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Single long-running backend     | Simple deployment and persistent WebSocket connections    | Single process is a failure point and a scaling bottleneck.                        |
| PostgreSQL as source of truth   | Transactions, durable history and reliable ball replay    | Database reads and retained history increase with traffic and time.                |
| Monotonic sequences and replay  | Fans can recover after disconnection                      | Large replay requests require retained data and careful synchronization.           |
| In-memory WebSocket registry    | Efficient broadcast for the current demo                  | Different backend instances cannot share connections without event distribution.   |
| Transactional prediction locks  | Fair scoring and duplicate prevention                     | High concurrency can increase lock contention.                                     |
| Async AI after ball persistence | AI latency does not directly block recorded score updates | Commentary or highlights can arrive late or fail; model outputs may be inaccurate. |
| DB-backed commentary recovery   | Retries stale generation without duplicate rows           | A dedicated durable AI queue would be more robust across worker failures.          |
| Latest 10 cycles in the UI      | Keeps the scorecard selector manageable                   | UI filtering does not delete older records; storage needs monitoring.              |
| Vercel frontend + EC2 backend   | Fast frontend delivery and persistent backend             | Backend DNS, uptime and cloud costs must be managed independently.                 |

The EC2 hostname is based on its public IP. Address changes can require updating DNS and routing. The continuous simulator also consumes AI inference and database resources even when there are no active fans.

## 9. Validation Evidence

| Observed test                 | Result                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Local synchronized fan-out    | 50 clients, 500 deliveries, 10 ms max fan-out spread, zero gaps and duplicates.                                                            |
| Production secure WSS fan-out | 50 clients, 500 deliveries, 40 ms max fan-out spread, zero gaps and duplicates.                                                            |
| Local reconnect               | Six missed balls recovered after 15 seconds offline, followed by three live balls.                                                         |
| Prediction consistency        | Concurrent conflict, scoring and leaderboard checks passed.                                                                                |
| AI features                   | Representative model responses, persisted data and commentary recovery tested.                                                             |
| Production REST               | Health, authentication, match progression, prediction window, history, leaderboard and Ask Match verified; fan admin request returned 403. |
| Final browser walkthrough     | Incognito UI and user-facing feature checks completed.                                                                                     |

The production fan-out benchmark measures relative receipt spread among synchronized clients on one test machine. It does not establish absolute network latency worldwide or prove capacity at 100,000 concurrent fans.

## 10. Scaling Plan

A larger deployment would separate the simulator, WebSocket gateways and AI processing rather than simply launching multiple copies of the current simulator.

```mermaid
flowchart TD
    F[Fans] --> LB[WebSocket-capable load balancer]
    LB --> G1[WebSocket and API server 1]
    LB --> G2[WebSocket and API server N]
    G1 <--> R[Redis Pub/Sub]
    G2 <--> R
    S[Dedicated simulator] --> DB[(PostgreSQL)]
    S --> R
    S --> Q[Durable AI job queue]
    Q --> W[AI workers]
    W --> DB
    W --> R
    G1 --> DB
    G2 --> DB
```

Redis would distribute events across backend instances and support shared rate limiting. A dedicated simulator would preserve a single source of delivery generation. Independent AI workers would bound inference concurrency and retry failures without affecting WebSocket throughput.

Further improvements include recent-delivery caching, paginated replay and history, a retention policy, operational monitoring and higher-load tests.

This is the proposed next architecture, not the currently deployed one.

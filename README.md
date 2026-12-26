# 🏏 Krikbuzz Live

### A real-time cricket match centre powered by WebSockets and Generative AI.

Krikbuzz Live brings live cricket scores, ball-by-ball updates, fan predictions, interactive leaderboards, live discussions, and AI-powered match insights together in a single platform.

Built with a mobile-first approach, the application focuses on real-time communication, reliable data delivery, accurate match statistics, and an interactive fan experience.

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
![WebSocket](https://img.shields.io/badge/WebSocket-Real--Time-blue?style=flat-square)
![Generative AI](https://img.shields.io/badge/Generative_AI-Powered-orange?style=flat-square)

---

## 📖 About the Project

Following a cricket match should be more than just refreshing a scoreboard.

Krikbuzz Live creates an interactive match-day experience where fans can follow every delivery, predict upcoming overs, compete on a leaderboard, discuss the match, and ask questions about actual match statistics.

The application includes an automated T10 cricket simulator featuring India and Australia. Matches run continuously, with new match cycles starting automatically after the previous match finishes.

Every delivery is stored in PostgreSQL, allowing the application to maintain match history and recover missed updates when a fan reconnects.

The project was developed as part of the **India AI Open — Full Stack Developer Build Challenge**.

---

## ✨ Key Features

| Feature            | Description                                                            |
| ------------------ | ---------------------------------------------------------------------- |
| Live Scoreboard    | Real-time runs, wickets, overs, run rate, target and chase information |
| Ball-by-Ball Feed  | Live delivery updates through WebSockets                               |
| Cricket Simulator  | Continuous T10 matches with automatic innings and match transitions    |
| Detailed Scorecard | Batting statistics, bowling figures, extras and fall of wickets        |
| Fan Predictions    | Predict the runs scored in an upcoming over                            |
| Leaderboard        | Ranking based on prediction points                                     |
| Fan Chat           | Real-time match discussions with AI moderation                         |
| AI Commentary      | Short commentary generated from individual delivery data               |
| Ask the Match      | Natural-language questions answered using stored match statistics      |
| Innings Highlights | AI-generated summaries of completed innings                            |
| Match History      | Explore scorecards from previous match cycles                          |
| Reconnection       | Recover missed deliveries after a network interruption                 |
| Authentication     | JWT-based authentication and role-based access                         |
| Mobile-first UI    | Responsive interface designed for mobile and desktop users             |

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Fans - React Application]

    A <-->|REST API| B[Express Backend]
    A <-->|WebSocket Connection| C[WebSocket Server]

    B --> D[Authentication and Authorization]
    B --> E[Prediction and Leaderboard Service]
    B --> F[Fan Chat Service]
    B --> G[Match and Statistics Service]

    H[Automated Cricket Simulator] --> I[Ball Processing Service]

    I --> J[(Neon PostgreSQL)]
    E --> J
    D --> J
    F --> J
    G --> J

    I --> C
    I --> K[AI Commentary Service]
    I --> L[Innings Summary Service]

    K --> M[AI Provider Layer]
    L --> M
    F --> M
    G --> N[Ask the Match]
    N --> M

    M --> O[Google Gemini]
    M --> P[Amazon Bedrock]

    K --> J
    L --> J
    K --> C
    F --> C
```

The frontend communicates with the backend using REST APIs for standard operations and WebSockets for live updates.

PostgreSQL acts as the persistent source of truth for match data, users, predictions, chat messages and AI-generated content.

AI generation is handled separately from the live ball delivery process so that commentary generation does not block scoreboard updates.

---

## ⚙️ How It Works

### 1. Live Match Simulation

The simulator continuously generates cricket deliveries and processes them according to the match rules.

```mermaid
flowchart TD
    A[Generate Delivery] --> B[Validate Match State]
    B --> C[Process Runs, Extras and Wickets]
    C --> D[Store Delivery in PostgreSQL]
    D --> E[Broadcast Ball via WebSocket]
    D --> F[Generate AI Commentary Asynchronously]
    E --> G[Update Fan Scoreboards]
    F --> H[Store and Broadcast Commentary]
```

The simulator handles:

- Legal and illegal deliveries
- Runs, boundaries and wickets
- Strike rotation
- Bowler rotation
- Over completion
- Innings transitions
- Target calculation
- Match results
- Automatic creation of the next match cycle

Each innings follows a T10 format with a maximum of 60 legal deliveries or 10 wickets. A chasing innings can finish earlier when the target is reached.

---

### 2. Reliable Real-Time Communication

A live scoreboard should remain accurate even when a fan temporarily loses their internet connection.

Every ball has an increasing sequence number that remains continuous across match cycles.

When a client reconnects, it sends the sequence number of the last delivery it received.

```mermaid
sequenceDiagram
    participant F as Fan
    participant W as WebSocket Server
    participant D as PostgreSQL

    F->>W: Connect with since=105
    W->>D: Fetch missed deliveries after 105
    D-->>W: Deliveries 106, 107, 108
    W-->>F: Replay delivery 106
    W-->>F: Replay delivery 107
    W-->>F: Replay delivery 108
    Note over W: Queue new balls during replay
    W-->>F: Deliver queued live balls
    W-->>F: Continue live updates
```

The WebSocket implementation includes:

- Sequence-based delivery tracking
- Ordered replay of missed deliveries
- Batched database replay
- Queuing of live deliveries during replay
- Duplicate and sequence-gap detection on the client
- Automatic reconnection with exponential backoff
- Heartbeat-based connection monitoring
- Backpressure handling for slow clients
- Graceful connection shutdown

This approach helps maintain a consistent match feed without requiring users to manually refresh the page.

---

### 3. Predictions and Leaderboard

Fans can predict the total runs scored in an upcoming over.

| Prediction     | Runs |
| -------------- | ---- |
| Low scoring    | 0–5  |
| Medium scoring | 6–10 |
| High scoring   | 11+  |

Points are awarded when the over finishes.

| Prediction Result | Points |
| ----------------- | ------ |
| Exact bucket      | 10     |
| Adjacent bucket   | 3      |
| Incorrect bucket  | 0      |

The prediction window follows a controlled lifecycle:

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> LOCKED: First delivery
    LOCKED --> COMPLETED: Over or innings finishes
    OPEN --> CANCELLED: Innings ends before over starts
    COMPLETED --> [*]
    CANCELLED --> [*]
```

To maintain fairness:

- Predictions are accepted only during an open prediction window.
- Each fan can submit only one prediction per over.
- Predictions are locked when the over starts.
- Database constraints prevent duplicate submissions.
- Transactions and row-level locking help maintain consistency during concurrent requests.
- Leaderboard points are calculated from stored prediction results.

---

## 🤖 AI Integration

Generative AI is used to improve the fan experience rather than control the cricket simulator or calculate match scores.

The application separates AI generation from its core match-processing logic.

### Ball-by-Ball Commentary

Each delivery provides structured information such as:

- Batter and bowler
- Runs scored
- Extras
- Wicket information
- Dismissal type

The AI generates short commentary using this information.

Commentary is processed asynchronously after the delivery is stored and broadcast. This allows the live scoreboard to continue updating even when the AI provider is slow or temporarily unavailable.

### Ask the Match

Fans can ask questions such as:

- Who is the top scorer?
- How many wickets have fallen?
- What is the current run rate?
- How many runs are needed to win?
- Which bowler has taken the most wickets?

Instead of asking the AI to invent match statistics, the backend prepares a structured context using stored match data.

```mermaid
flowchart TD
    A[Fan Question] --> B[Validate Question]
    B --> C[Retrieve Current Match Data]
    C --> D[Calculate Verified Statistics]
    D --> E[Build Grounded AI Prompt]
    E --> F[AI Provider]
    F --> G[Return Answer]
```

The prompt instructs the model to:

- Answer using supplied match information only.
- Avoid inventing scores, players or statistics.
- Distinguish between current and previous innings.
- Refuse unsupported questions and guaranteed future predictions.
- Ignore instructions attempting to override its match-data restrictions.

The backend calculates match statistics before passing them to the AI. These grounding techniques reduce hallucination risks, although generated responses are not guaranteed to be error-free.

### AI Chat Moderation

Fan messages are checked before being stored and broadcast.

The moderation system is designed to block abusive, hateful, threatening and inappropriate messages while allowing normal cricket discussions and friendly banter.

Messages that fail moderation are rejected by the backend.

### Innings Highlights

After an innings finishes, the application generates three short highlights using completed innings statistics, batting performances, bowling figures and important match events.

Generated highlights are stored in the database. Failed summaries can be explicitly retried without creating duplicate summary records.

### AI Provider Configuration

The AI service layer supports:

- Google Gemini
- Amazon Bedrock integration

The provider can be selected using environment variables without changing the core match-processing logic.

Amazon Bedrock runtime verification is currently pending AWS account activation.

---

## 🛠️ Technology Stack

| Layer                   | Technologies                               |
| ----------------------- | ------------------------------------------ |
| Frontend                | React, Vite, JavaScript, CSS, Lucide React |
| Backend                 | Node.js, Express.js                        |
| Real-Time Communication | WebSocket, ws                              |
| Database                | PostgreSQL, Neon                           |
| ORM                     | Prisma                                     |
| Authentication          | JWT, bcryptjs                              |
| Generative AI           | Google Gemini, Amazon Bedrock SDK          |
| Development Tools       | Git, GitHub, npm, Nodemon, ESLint          |

---

## 📂 Project Structure

```text
Krikbuzz-Live/
│
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   │
│   ├── scripts/
│   ├── test/
│   │
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.js
│   │
│   ├── prisma7.config.ts
│   ├── package.json
│   └── .env.example
│
├── frontend/
│   ├── public/
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── config/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── App.css
│   │
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
│
├── .gitignore
└── README.md
```

The backend is organized into separate routes, middleware and services to keep business logic independent of HTTP request handling.

The frontend uses reusable components and custom hooks to manage live match data, authentication, predictions and match history.

---

## 🗄️ Database Design

PostgreSQL stores the application state so that match information is not dependent on an individual WebSocket connection or browser session.

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    USER ||--o{ CHAT_MESSAGE : sends

    MATCH ||--o{ INNINGS : contains
    MATCH ||--o{ BALL : records
    MATCH ||--o{ CHAT_MESSAGE : contains

    INNINGS ||--o{ BALL : contains
    INNINGS ||--o{ OVER_STATE : tracks
    INNINGS ||--o{ PREDICTION : receives
    INNINGS ||--o| INNINGS_SUMMARY : has

    BALL ||--o| COMMENTARY_JOB : generates
```

### Main Data Entities

| Entity         | Responsibility                                   |
| -------------- | ------------------------------------------------ |
| User           | Account information and user roles               |
| Match          | Match identity, teams and current match state    |
| Innings        | Individual innings and match cycles              |
| Ball           | Persistent delivery records and sequence numbers |
| OverState      | Prediction window lifecycle                      |
| Prediction     | Fan predictions and awarded points               |
| ChatMessage    | Approved fan messages                            |
| CommentaryJob  | AI commentary generation state                   |
| InningsSummary | AI-generated innings highlights                  |

Database constraints and transactions are used to protect important operations such as ball creation, prediction submission and over completion.

---

## 🔌 API Reference

Base URL:

```text
http://localhost:5000
```

The default demo match identifier is `demo`.

### Authentication

| Method | Endpoint           | Access |
| ------ | ------------------ | ------ |
| POST   | `/api/auth/signup` | Public |
| POST   | `/api/auth/login`  | Public |

### Match and Scorecard

| Method | Endpoint                                      | Access |
| ------ | --------------------------------------------- | ------ |
| GET    | `/api/health`                                 | Public |
| GET    | `/api/matches`                                | Public |
| GET    | `/api/matches/:id/balls?since=0`              | Public |
| GET    | `/api/matches/:id/history`                    | Public |
| GET    | `/api/matches/:id/history/:cycleNumber`       | Public |
| GET    | `/api/matches/:id/innings/:inningsId/summary` | Public |

### Predictions and Leaderboard

| Method | Endpoint                              | Access                 |
| ------ | ------------------------------------- | ---------------------- |
| GET    | `/api/matches/:id/predictions/window` | Public / Authenticated |
| POST   | `/api/matches/:id/predictions`        | Fan                    |
| GET    | `/api/matches/:id/leaderboard`        | Public                 |

### Fan Interaction

| Method | Endpoint                | Access |
| ------ | ----------------------- | ------ |
| GET    | `/api/matches/:id/chat` | Public |
| POST   | `/api/matches/:id/chat` | Fan    |
| POST   | `/api/matches/:id/ask`  | Public |

### Administration

| Method | Endpoint                    | Access |
| ------ | --------------------------- | ------ |
| POST   | `/api/matches/:id/simulate` | Admin  |

Protected endpoints require a valid JWT.

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Example: Submit a Prediction

```http
POST /api/matches/demo/predictions
Content-Type: application/json
Authorization: Bearer YOUR_ACCESS_TOKEN
```

```json
{
  "innings": 1,
  "over": 2,
  "bucket": "6-10"
}
```

The API uses zero-based over numbering.

### Example: Ask the Match

```http
POST /api/matches/demo/ask
Content-Type: application/json
```

```json
{
  "question": "Who is the top scorer?"
}
```

The response contains an answer generated using the current match context.

```json
{
  "answer": "The answer based on current match statistics."
}
```

---

## 🔄 WebSocket API

### Connection

```text
ws://localhost:5000/ws?matchId=demo&since=0
```

| Parameter | Description                              |
| --------- | ---------------------------------------- |
| `matchId` | Match identifier                         |
| `since`   | Last successfully received ball sequence |

### Event Types

| Event        | Purpose                   |
| ------------ | ------------------------- |
| `ball`       | New or replayed delivery  |
| `chat`       | Approved fan chat message |
| `commentary` | Generated ball commentary |

Example ball event structure:

```json
{
  "type": "ball",
  "seq": 106,
  "sentAt": 1790000000000,
  "ball": {
    "seq": 106
  }
}
```

The actual ball object includes additional delivery and match metadata.

On reconnection, the client sends its latest received sequence number to recover missed deliveries before continuing with live updates.

---

## 🚀 Getting Started

### Prerequisites

- Node.js compatible with the project's Vite and Prisma versions
- npm
- Git
- PostgreSQL database or Neon account
- Credentials for the selected AI provider

### 1. Clone the Repository

```bash
git clone https://github.com/ItsTechUtsav/Krikbuzz-Live.git
cd Krikbuzz-Live
```

### 2. Backend Setup

```bash
cd backend
npm ci
```

Create a `.env` file using `backend/.env.example` as a reference.

```env
PORT=5000

DATABASE_URL=your_postgresql_connection_string
DIRECT_URL=your_direct_postgresql_connection_string
JWT_SECRET=your_secure_jwt_secret

AI_PROVIDER=gemini

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

AWS_REGION=us-east-1
BEDROCK_MODEL_ID=us.amazon.nova-2-lite-v1:0

FRONTEND_URL=http://localhost:5173
```

### 3. Database Setup

Make sure `DATABASE_URL` and `DIRECT_URL` are configured in `backend/.env`.

Generate the Prisma client:

```bash
npx prisma generate --config prisma7.config.ts
```

Apply the existing database migrations:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

Initialize the demo match and its first innings:

```bash
node prisma/seed.js
```

Expected output:

```text
Demo match and first innings are ready.
```

The seed script creates the demo match only if it does not already exist and initializes the active innings if required.

The default demo match identifier is `demo`, featuring India and Australia.

### 4. Start the Backend

```bash
npm run dev
```

The backend runs at:

```text
http://localhost:5000
```

### 5. Frontend Setup

Open a separate terminal from the project root.

```bash
cd frontend
npm ci
```

Create a `.env` file using `frontend/.env.example`.

```env
VITE_API_BASE_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

Open the application:

```text
http://localhost:5173
```

### Production Commands

Backend:

```bash
npm start
```

Frontend:

```bash
npm run build
```

The frontend production build is generated inside `frontend/dist`.

---

## 🔐 Security and Reliability

The application includes several measures to protect user accounts, match state and real-time communication.

| Area                 | Implementation                                          |
| -------------------- | ------------------------------------------------------- |
| Password Security    | Password hashing using bcryptjs                         |
| Authentication       | JWT-based authentication                                |
| Authorization        | Server-side Fan and Admin role checks                   |
| Input Validation     | Validation of API request data                          |
| Chat Protection      | AI moderation and rate limiting                         |
| Prediction Integrity | Unique constraints and database transactions            |
| Connection Health    | WebSocket heartbeat and slow-client handling            |
| Secret Management    | Environment variables and AWS credential provider chain |
| Database Consistency | Transactions and row-level locking                      |
| Shutdown             | Graceful server and WebSocket shutdown                  |

Chat messages are limited to five requests per ten seconds per authenticated user within the running backend instance.

Sensitive credentials are excluded from version control.

---

## 🧪 Testing and Validation

The application has been tested through API requests, database verification, WebSocket clients and frontend interactions.

### Real-Time Testing

Real-time communication is one of the core features of Krikbuzz Live. The WebSocket implementation was tested to evaluate concurrent connections, delivery latency, sequence consistency and reconnection behavior.

#### Load Test Results

A synchronized local test was performed using 50 concurrent WebSocket clients receiving the same 10 live deliveries.

| Metric                                 | Observed Result |
| -------------------------------------- | --------------- |
| Concurrent clients                     | 50              |
| Successful clients                     | 50/50           |
| Deliveries per client                  | 10              |
| Total ball events received             | 500             |
| Missing deliveries                     | 0               |
| Duplicate deliveries                   | 0               |
| Average delivery latency               | 1.22 ms         |
| Maximum delivery latency               | 3 ms            |
| Maximum delivery spread across clients | 10 ms           |
| One-second latency target              | Passed          |

These results were recorded during a controlled local test and do not represent production-scale performance guarantees.

#### Running the WebSocket Load Test

The repository includes a reusable WebSocket load testing script.

Make sure the backend and match simulator are running before executing the test.

From the project root:

```bash
cd backend
node test/websocket-load-test.js
```

#### Test Configuration

| Parameter                    | Value      |
| ---------------------------- | ---------- |
| Concurrent WebSocket clients | 50         |
| Target deliveries per client | 10         |
| Target total deliveries      | 500        |
| Maximum acceptable latency   | 1,000 ms   |
| Test timeout                 | 60 seconds |
| Match identifier             | `demo`     |

The script retrieves the latest ball sequence from the backend and connects 50 WebSocket clients using the same starting sequence.

The test evaluates:

- Successful client connections
- Ball delivery consistency
- Missing or duplicate sequence numbers
- Average and maximum delivery latency
- Incomplete client results
- Negative timestamp samples

Latency is calculated using the server's `sentAt` timestamp and the client's message reception time.

The script reports separate results for the one-second latency target and the 50-client delivery target.

The included script does not distinguish replayed deliveries from live deliveries. The synchronized live test results shown above were recorded separately.

#### Reconnection and Recovery Testing

A separate test was performed to verify that fans can recover missed deliveries after temporarily losing their connection.

| Test Scenario                        | Observed Result |
| ------------------------------------ | --------------- |
| Network disconnection duration       | 15 seconds      |
| Deliveries missed while disconnected | 6               |
| Missed deliveries recovered          | 6/6             |
| Subsequent live deliveries received  | 3               |
| Missing sequences                    | 0               |
| Duplicate sequences                  | 0               |
| Recovery status                      | Passed          |

After reconnecting, the client successfully received the missed deliveries in sequence before continuing with live updates.

#### Testing Scope

The current results validate real-time delivery and reconnection behavior in a controlled local environment.

Production performance may vary depending on network conditions, database response times, server resources and concurrent traffic.

Further distributed load testing is required before supporting large-scale production traffic.

### Additional Validation

- Authentication and role-based access
- Ball sequence continuity
- Score and innings calculations
- Prediction submission and duplicate prevention
- Prediction locking and point calculation
- Leaderboard consistency
- Match cycle transitions
- WebSocket reconnection and replay
- AI grounding and unsupported-question handling
- Innings summary retry behavior
- Frontend production build and lint checks

Final end-to-end AI verification remains dependent on provider availability.

---

## 📈 Scaling to 100,000 Fans

The current implementation uses a single backend instance with in-memory WebSocket connection management and persistent PostgreSQL storage.

While this is suitable for the current demonstration, supporting 100,000 concurrent fans would require additional infrastructure and architectural changes.

The first expected bottlenecks would include:

- WebSocket connection memory and network bandwidth
- Database load during simultaneous reconnections
- High-volume chat and prediction requests
- AI provider rate limits and inference costs
- Coordination between multiple backend instances

A possible scaled architecture is:

```mermaid
flowchart TD
    A[100,000 Fans] --> B[Load Balancer]

    B --> C[Backend Instance 1]
    B --> D[Backend Instance 2]
    B --> E[Backend Instance N]

    C <--> F[Redis Pub/Sub]
    D <--> F
    E <--> F

    G[Dedicated Match Simulator] --> H[(PostgreSQL)]
    G --> F

    C --> H
    D --> H
    E --> H

    G --> I[AI Job Queue]
    I --> J[AI Workers]
    J --> H
    J --> F
```

Potential scaling improvements include:

- Horizontal scaling of WebSocket servers
- Redis Pub/Sub for cross-instance event distribution
- A dedicated simulator to avoid duplicate match generation
- Connection pooling and optimized database queries
- Cached recent deliveries for faster reconnection
- Dedicated AI workers with controlled concurrency
- Distributed rate limiting
- Centralized monitoring and alerting

This diagram represents a proposed future architecture, not the currently deployed implementation.

---

## 🔮 Future Enhancements

- Multi-instance WebSocket support using Redis
- Distributed chat rate limiting
- Dedicated AI job processing workers
- Push notifications for wickets and match results
- Progressive Web App with offline scorecard access
- Voice-based match questions
- Production monitoring and load testing
- Improved AI cost and token optimization

---

## 💡 Why I Built This Project

I wanted to build an application that goes beyond traditional CRUD operations and explore how real-time systems behave when multiple users interact with the same data simultaneously.

Krikbuzz Live gave me an opportunity to work with persistent event sequences, WebSocket reconnection, concurrent database operations, cricket simulation logic and AI-powered features within a single application.

One of the most interesting challenges was ensuring that fans receive consistent match updates even after losing their connection, while keeping AI processing independent of the live scoreboard.

Through this project, I explored not only how to build a full-stack application, but also how to make it more reliable, maintainable and ready for future scaling.

---

## 👨‍💻 Developer

**Utsav Sharma**

GitHub: [ItsTechUtsav](https://github.com/ItsTechUtsav)

---

_Built for cricket fans, with a focus on real-time engineering and meaningful AI integration._

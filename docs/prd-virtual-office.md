# PRD: Virtual Office — OpsHub Live Workspace Visualisatie

**Status:** Approved ✅  
**Versie:** 1.0  
**Datum:** 18 februari 2026  
**Owner:** CodeVier Product Team

---

## 1. Overview

De **Virtual Office** is een nieuwe full-page feature in OpsHub die het CodeVier team en alle AI agents visualiseert in een isometrische pixel-art kantooromgeving. Het doel: real-time inzicht in wie er aan het werk is, wat ze doen, en hoe het team samenwerkt — zowel mensen als agents.

### Kernidee
Een live, interactieve kantoorvisualisatie waar:
- **AI agents** altijd aanwezig zijn en hun status real-time tonen (idle, working, designing, communicating)
- **Team members** in/uit lopen op basis van activiteit (Discord, Telegram, GitHub, OpsHub)
- **Interacties** zichtbaar zijn (Quint loopt naar agents, vergaderingen, standups)
- **Werkplekken** visueel gescheiden zijn (CodeVier HQ + ThreeStack Labs)

---

## 2. Doel & Motivatie

### Waarom?
- **Transparantie:** Zie in één oogopslag wat het hele team (incl. agents) aan het doen is
- **Context awareness:** Begrijp of iemand beschikbaar is voordat je een vraag stelt
- **Team cohesie:** Creëer een gevoel van "samen werken" ook al is alles remote/async
- **Agent monitoring:** Maak agent activiteit tastbaar en zichtbaar voor stakeholders
- **Fun factor:** Maak werk leuker door gamification/visualisatie

### Succescriteria
- Team opent /office minimaal 1x per dag
- Agents zijn real-time te monitoren zonder log files te lezen
- Stakeholders kunnen agent status checken zonder technische kennis
- Feature wordt genoemd in externe demos/pitches als unique selling point

---

## 3. Scope & Requirements

### In Scope (v1)
✅ Isometrische kantoormap met 2 zones (CodeVier HQ + ThreeStack Labs)  
✅ 11 characters met vaste posities (7 agents + 4 team members)  
✅ Live status indicators (🟢 actief, 🟡 idle, ⚫ offline)  
✅ Klikbaar detail panel per character  
✅ Polling-based updates (elke 15 sec via `/api/office/status`)  
✅ Frontend: Pixi.js geïntegreerd in Next.js OpsHub app  
✅ Backend: API endpoint voor aggregated status data  

### In Scope (v2)
✅ Walk cycle animaties (4 richtingen × 4 frames)  
✅ Team members lopen kantoor in/uit bij activiteit  
✅ Agents bewegen tussen bureau ↔ koffie ↔ vergadertafel  
✅ A* pathfinding op grid  
✅ WebSocket upgrade voor real-time updates  

### In Scope (v3)
✅ Chat bubbles boven characters  
✅ Wake/assign task vanuit office view  
✅ Mini-schermen op bureaus tonen activiteit  
✅ Vergadertafel actief bij standups  
✅ Whiteboard in ThreeStack toont pipeline  
✅ Ambient animaties (klok, koffiemachine, screensaver)  
✅ Optioneel: subtle sound effects (keyboard typing, footsteps)  

### Out of Scope
❌ VR/3D visualisatie  
❌ User-customizable kantoorindeling  
❌ Video chat integratie  
❌ Mobile app (desktop-first, simplified responsive view in v3)  

---

## 4. User Experience

### Page Location
**URL:** `/office` in OpsHub app  
**Navigation:** Sidebar item "Office" met 🏢 icoon  
**Layout:** Full-page canvas, geen sidebar/header overlap  

### Kantoor Layout

```
┌─────────────────────────────────────────────────────┐
│                  CodeVier HQ                        │
│                                                     │
│   ┌──────┐         ┌──────┐         ┌──────┐      │
│   │Quint │         │Corey │         │Pixie │      │
│   └──────┘         └──────┘         └──────┘      │
│                                                     │
│              ┌─────────────┐                        │
│              │ Vergader-   │                        │
│              │   tafel     │                        │
│              └─────────────┘                        │
│                                                     │
│   ┌──────┐                          ┌──────┐       │
│   │Wally │         ☕ Koffie         │ ...  │       │
│   └──────┘                          └──────┘       │
│                                                     │
│   ┌───────────────────────────────────────┐        │
│   │  🏢 ThreeStack Labs                   │        │
│   │                                       │        │
│   │  ┌──────┐   ┌──────┐   ┌──────┐     │        │
│   │  │ Sage │   │ Bolt │   │ Wren │     │        │
│   │  └──────┘   └──────┘   └──────┘     │        │
│   │                                       │        │
│   │  Whiteboard: Product Pipeline         │        │
│   └───────────────────────────────────────┘        │
└─────────────────────────────────────────────────────┘
```

### Characters

#### AI Agents (altijd aanwezig)
| Character | Emoji | Rol | Werkplek | Data Source |
|-----------|-------|-----|----------|-------------|
| Quint | 🔥 | AI assistent, coördinator | CodeVier HQ | OpenClaw main agent sessies |
| Corey | 🧠 | Backend Sonnet worker | CodeVier HQ | Sonnet gateway (port 41960) |
| Pixie | 🎨 | Frontend Sonnet worker | CodeVier HQ | Sonnet gateway (port 41960) |
| Wally | 🛡️ | DevOps Sonnet worker | CodeVier HQ | Sonnet gateway (port 41960) |
| Sage | 🧠 | ThreeStack architect | ThreeStack Labs | ThreeStack sessie data |
| Bolt | ⚡ | ThreeStack backend | ThreeStack Labs | ThreeStack sessie data |
| Wren | 🕊️ | ThreeStack frontend | ThreeStack Labs | ThreeStack sessie data |

#### Team Members (dynamic presence)
| Character | Rol | Activiteit triggers |
|-----------|-----|---------------------|
| Ruud | Co-founder | Discord, Telegram, OpsHub sessie, GitHub |
| Roland | Co-founder | Discord, Telegram, OpsHub sessie, GitHub |
| Marijn | Co-founder | Discord, Telegram, OpsHub sessie, GitHub |
| Bas | Team member | Discord, Telegram, OpsHub sessie, GitHub |

**Presence logic:**
- Verschijnen bij eerste activiteit (loopt kantoor in)
- Blijven zichtbaar tijdens activiteit
- Na 15 min inactiviteit: lopen kantoor uit
- Activiteit = Discord bericht, Telegram bericht, OpsHub klik, GitHub commit/PR

### Agent Status Mapping

| Status | Visueel | Trigger |
|--------|---------|---------|
| **Idle** | Rondhangen, koffie halen, stretchen | Geen actieve sessie |
| **Working** | Achter bureau, typen animatie | Exec/code tools actief |
| **Designing** | Bij tekentablet/scherm met kleuren | Stitch tools gebruikt |
| **Communicating** | Loopt naar andere agent | sessions_send actief |
| **Quint brieft agent** | Quint loopt naar agent bureau | Quint → agent taak delegatie |
| **Error/Blocked** | Rood vraagteken boven hoofd | Tool error, wacht op input |
| **Sleeping** | Lampje uit bij bureau | Buiten wake schedule |

### Detail Panel (klik op character)

**Layout:** Rechter sidebar slide-in (40% breedte)

**Inhoud:**
```
┌─────────────────────────────┐
│  🔥 Quint                   │
│  AI Assistent               │
├─────────────────────────────┤
│  Status: 🟢 Working         │
│  Taak: Deploying OpsHub     │
│  Laatste activiteit:        │
│  2 min geleden              │
├─────────────────────────────┤
│  Wake Schedule:             │
│  Altijd actief (24/7)       │
│                             │
│  Recent Standup:            │
│  "Deployed v2.1, monitoring │
│   new analytics feature"    │
├─────────────────────────────┤
│  [Wake Agent]               │
│  [View Tasks]               │
│  [Open Chat]                │
└─────────────────────────────┘
```

**Voor agents:**
- Wake cycle info
- Recente standup message
- Actieve tools/sessies
- Error state (indien van toepassing)

**Voor team members:**
- Laatste platform (Discord/Telegram/GitHub/OpsHub)
- Laatste bericht/commit preview
- Online sinds timestamp

---

## 5. Technische Architectuur

### Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend Framework** | Next.js 14+ (App Router) | OpsHub app foundation |
| **Rendering Engine** | Pixi.js v8 | Canvas-based isometric rendering |
| **State Management** | React Context + Zustand | Character states, UI state |
| **Real-time (v2)** | WebSocket (Socket.io) | Live status updates |
| **Pathfinding** | A* algorithm | Character movement |
| **Sprites** | 32x32 pixel art sprite sheets | ~20 frames per character |
| **Tilemap** | Tiled editor → JSON export | Kantoorindeling |

### Sprite Requirements

**Character sprites (11 characters × ~20 frames each):**
- Idle: 4 frames (breathing animation)
- Walk: 4 directions × 4 frames = 16 frames
- Type: 4 frames (typing at desk)
- Talk: 4 frames (hand gestures)
- Special: per-character (Quint running, Pixie drawing, etc.)

**Tile size:** 64×32 isometric diamonds  
**Character size:** ~32×48 (fits in 1 tile with headroom)  
**Color palette:** Dark mode — grays, blues, accent colors per character  

### API Design

#### `GET /api/office/status`

**Response:**
```json
{
  "agents": [
    {
      "id": "quint",
      "name": "Quint",
      "emoji": "🔥",
      "role": "AI Assistant",
      "zone": "codevierHQ",
      "status": "working",
      "position": { "x": 5, "y": 3 },
      "currentTask": "Deploying OpsHub v2.1",
      "lastActivity": "2026-02-18T19:10:00Z",
      "wakeSchedule": "24/7",
      "recentStandup": "Deployed v2.1, monitoring analytics"
    }
  ],
  "teamMembers": [
    {
      "id": "ruud",
      "name": "Ruud",
      "role": "Co-founder",
      "present": true,
      "position": { "x": 8, "y": 5 },
      "status": "active",
      "lastActivity": "2026-02-18T19:12:00Z",
      "lastPlatform": "discord",
      "lastAction": "Sent message in #general"
    }
  ],
  "interactions": [
    {
      "type": "briefing",
      "from": "quint",
      "to": "corey",
      "startedAt": "2026-02-18T19:05:00Z"
    }
  ],
  "timestamp": "2026-02-18T19:13:00Z"
}
```

**Caching:** 5 sec server-side cache  
**Polling interval (v1):** 15 sec client-side  
**WebSocket event (v2):** `office:status:update`  

### Data Sources

#### Agent Status
- **Quint:** OpenClaw main agent sessie logs
  - Parse `/home/quint/.openclaw/sessions/` JSON files
  - Check active tools (exec, browser, message)
  - Read last standup from memory
  
- **Corey/Pixie/Wally:** Sonnet gateway API
  - `GET http://localhost:41960/api/sessions` (authenticated)
  - Active sessions = working
  - Idle timeout = 10 min

- **Sage/Bolt/Wren:** OpenClaw main gateway sessie data
  - Parse `/home/quint/.openclaw/agents/{sage,bolt,wren}/sessions/` JSON files
  - Same approach as Quint, different agent directories
  - Gateway port: 41937 (main OpenClaw instance)

#### Team Member Presence
- **Discord:** Bot event listener (`messageCreate`)
  - Cache userId → timestamp in PostgreSQL (presence_log table)
  - Expire after 15 min
  
- **Telegram:** Bot webhook events
  - Same PostgreSQL cache strategy
  
- **GitHub:** Webhook events (push, pull_request, pull_request_review)
  - Match author to team member
  - Update presence timestamp
  
- **OpsHub:** Frontend session tracking
  - Heartbeat every 30 sec from client
  - `POST /api/office/heartbeat { userId }`

### State Machine (per character)

```
┌──────┐
│ Idle │ ◄───────────────┐
└──┬───┘                 │
   │ task/activity       │ task complete
   ▼                     │
┌─────────┐              │
│ Walking │──────────────┤
└────┬────┘              │
     │ arrived           │
     ▼                   │
┌─────────┐              │
│ Working │──────────────┘
└─────────┘
```

**Transitions:**
- Idle → Walking: new task assigned, movement needed
- Walking → Working: arrived at destination (desk, coffee, meeting table)
- Working → Idle: task complete, timeout
- Any → Idle: error state, forced reset

### Pathfinding (v2)

**Grid:** 32×24 tiles (2048×768 px viewport)  
**Algorithm:** A* with Manhattan distance heuristic  
**Obstacles:** Walls, desks, ThreeStack glass walls (agents can see through, not walk through)  
**Speed:** 2 tiles/sec (slow walk), 4 tiles/sec (Quint running)  

---

## 6. Implementatie Fases

### Phase 1: Static Office + Live Status (v1)
**Doel:** Werkende visualisatie met real-time status, geen beweging

**Deliverables:**
- [ ] Kantoormap in Tiled editor (CodeVier HQ + ThreeStack Labs)
- [ ] 11 character sprites (idle frames only voor v1)
- [ ] Pixi.js canvas setup in `/office` page
- [ ] Tilemap renderer (JSON → Pixi)
- [ ] Character placement op vaste posities
- [ ] Status indicators (🟢🟡⚫ badges)
- [ ] Detail panel component (rechter sidebar)
- [ ] Backend: `/api/office/status` endpoint
- [ ] Data aggregatie: alle 11 characters
- [ ] Polling mechanisme (15 sec interval)
- [ ] Click handlers (character → detail panel)

**Success criteria:**
- Office page laadt binnen 2 sec
- Status updates binnen 15 sec na wijziging
- Alle 11 characters zichtbaar met correcte status

**Timeline:** 2 weken (sprint 1)

---

### Phase 2: Movement + Presence (v2)
**Doel:** Animaties, dynamic presence, real-time updates

**Deliverables:**
- [ ] Walk cycle sprites (4 dirs × 4 frames × 11 characters)
- [ ] A* pathfinding implementatie
- [ ] State machine per character
- [ ] Team member enter/exit animaties
- [ ] Agent movement triggers (idle → coffee, meeting called → table)
- [ ] WebSocket server (Socket.io)
- [ ] WebSocket client integratie
- [ ] Presence detection voor team members (Discord/Telegram/GitHub/OpsHub)
- [ ] Redis cache voor presence timestamps
- [ ] Interaction animations (Quint → agent briefing)

**Success criteria:**
- Characters bewegen smooth (geen teleporting)
- Team members verschijnen binnen 5 sec na activiteit
- Team members verdwijnen na 15 min inactiviteit
- Updates real-time via WebSocket (<1 sec latency)

**Timeline:** 3 weken (sprint 2-3)

---

### Phase 3: Interactie + Polish (v3)
**Doel:** Volledige interactiviteit, ambient details, productie-ready

**Deliverables:**
- [ ] Chat bubbles boven characters
- [ ] Wake agent button (vanuit detail panel)
- [ ] Assign task modal (vanuit office view)
- [ ] Mini-schermen op bureaus (tonen code/designs)
- [ ] Vergadertafel activatie bij standups
- [ ] Whiteboard in ThreeStack (product pipeline)
- [ ] Ambient animaties:
  - [ ] Klok (real-time)
  - [ ] Koffiemachine (steam)
  - [ ] Screensavers op idle computers
- [ ] Sound effects (optioneel):
  - [ ] Keyboard typing
  - [ ] Footsteps
  - [ ] Coffee machine
  - [ ] Door opening (team member enter)
- [ ] Performance optimizations
- [ ] Mobile responsive layout (scaled down view)

**Success criteria:**
- 60 FPS op desktop (1080p+)
- 30 FPS op tablet
- Wake agent functionaliteit werkt end-to-end
- Ambient details voelen levend maar niet afleidend

**Timeline:** 3 weken (sprint 4-5)

---

## 7. Success Metrics

### Engagement Metrics
- **Daily Active Users:** Hoeveel team members openen /office per dag
- **Session Duration:** Gemiddelde tijd op /office page
- **Interaction Rate:** % bezoekers die detail panel openen of agent waken

**Target (na 1 maand):**
- 80% van team opent /office minimaal 1x per dag
- Gemiddelde sessie 2+ minuten
- 40% opent detail panels

### Performance Metrics
- **Page Load Time:** <2 sec tot eerste render
- **FPS:** 60 FPS sustained op desktop
- **API Response Time:** /api/office/status <200ms p95
- **WebSocket Latency:** <1 sec voor status updates

### Functional Metrics
- **Agent Status Accuracy:** 95%+ correct binnen 15 sec
- **Presence Detection:** Team members verschijnen binnen 5 sec na activiteit
- **Uptime:** 99.5%+ (office feature niet crash OpsHub app)

---

## 8. Risks & Dependencies

### Technical Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| **Pixi.js performance issues** | Hoog | Sprite batching, object pooling, requestAnimationFrame throttling |
| **WebSocket scaling (v2)** | Medium | Socket.io single-instance (OpsHub is 1 server), fallback to polling |
| **Sprite asset creation tijd** | Medium | Start met placeholder sprites, itereer met designer |
| **A* pathfinding CPU cost** | Medium | Pre-compute walkable grid, cache paths, debounce movement |
| **Presence data staleness** | Laag | Aggressive cache expiry (15 min), fallback naar last known state |

### Dependencies

**Design:**
- Pixel art sprites (11 characters × 20 frames = 220 sprites)
- Kantoor tilemap design (CodeVier HQ + ThreeStack Labs)
- Color palette definitie

**Backend:**
- `/api/office/status` endpoint (aggregeert alle data sources)
- WebSocket server (v2)
- PostgreSQL presence_log table voor presence caching
- GitHub/Discord/Telegram webhook integratie

**Data Sources:**
- OpenClaw sessie logs (Quint)
- Sonnet gateway API (Corey/Pixie/Wally)
- ThreeStack sessie data (Sage/Bolt/Wren)
- OpsHub frontend heartbeat tracking

**External:**
- Tiled editor (gratis, open-source)
- Pixi.js (MIT licensed)
- Socket.io (MIT licensed)

---

## 9. Open Vragen

- [x] ~~Wie maakt de pixel art sprites?~~ → Pixie (AI generation + handmatige tweaks), eventueel sprite pack als basis
- [ ] Moet mobile versie simplified view zijn of volledig responsive?
- [ ] Sound effects aan/uit toggle in user preferences?
- [ ] Privacy: mogen stakeholders zien wat team members aan het doen zijn? (opt-in/opt-out?)
- [ ] Whiteboard content in ThreeStack: static image of live API data?
- [ ] Kunnen externe stakeholders (klanten) de office view zien? (read-only mode?)

---

## 10. Volgende Stappen

1. **Design kickoff** — Sprite style guide, kantoor layout concept
2. **Tech spike** — Pixi.js + Next.js integratie PoC (1 character, 1 room)
3. **API design review** — /api/office/status schema finaliseren
4. **Sprint planning** — v1 in backlog, resource allocatie
5. **Dependencies check** — Zijn alle data sources (Sonnet gateway, GitHub webhooks) beschikbaar?

---

**Goedkeuring nodig van:**
- [ ] Product Owner (Ruud)
- [ ] Tech Lead (Quint/Corey)
- [ ] Design Lead (Pixie + externe designer indien nodig)
- [ ] DevOps (Wally — server resources, WebSocket infra)

**Status:** Approved  
**Kickoff:** Immediate — v1 tasks assigned to Corey (backend) + Pixie (frontend/art)

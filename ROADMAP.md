# Otherland Network roadmap

Self-contained work packages for the remaining roadmap. Each package is sized for one agent and one pull request into `dev`. Architecture stays in [`ARCHITECTURE.md`](ARCHITECTURE.md). Decisions stay in [`docs/adr/`](docs/adr/README.md). Agent checks stay in [`AGENTS.md`](AGENTS.md).

Pick a package whose **status** is `ready`, or whose dependencies are already merged. Read that package file before editing. Stay inside the listed files. Packages that share files or a Candid interface are sequenced; do not start a blocked package early.

Status values: `ready` (no unfinished dependency), `blocked` (wait for listed packages), `parked` (later / lower priority; do not start unless the owner asks).

Every real-money or mainnet step needs explicit owner approval. Local-replica and UI-only work may proceed without that approval.

## Phases and tracks

**Phase A — Foundations that can start now.** Client rendering, the first `user_node` cycle-read fix, voice cap, and wallet chrome. Settings, TreeHouse export, keybindings, and the Replicant bridge wait until Wallet owns the first `index.html` edit.

**Phase B — Protocol and asset pipes.** Typed `user_node` results, Nostr signaling, hybrid `originUrl` assets, node-creation cap, genesis governance, and mobile layout.

**Phase C — User-funded nodes, privacy, and social.** Wallet deposits, dissolution refunds, Wait-for-Quiet execution, vetKeys private worlds, friend calling, inventory foundations.

**Phase D — Lifeforms and later economics.** Sovereign lifeform ownership, directory-listing fees, federated directory browse.

**Parked.** User-made UI, standalone TreeHouse server, offline friend DMs, `cardinal` orchestration, extra Library management.

| Track | Packages | Source |
| --- | --- | --- |
| Worlds | WP-001 … WP-006 | ADR 0001, README large-world pipeline |
| Cycles | WP-010 … WP-012 | ADR 0005 |
| Candid results | WP-020 … WP-022 | ADR 0006 |
| Signaling | WP-030 … WP-034 | ADR 0014 |
| Assets | WP-040 … WP-044 | ADR 0013, README TreeHouse export and `userConfig` |
| Voice and locomotion | WP-050 … WP-053 | ADR 0015, README multi-channel voice |
| Economics | WP-060 … WP-065 | ADR 0012 |
| Governance and privacy | WP-070 … WP-076, WP-079 | ADR 0011 |
| Lifeforms | WP-077, WP-078 | ADR 0011 |
| Polish | WP-080 … WP-092 | README future work |
| Parked | WP-101 … WP-105 | Owner lower priority |

## Collision rules

- Motoko / Candid / `mops.toml` work is one package at a time: WP-010 → WP-011 → WP-020 → WP-021 → WP-022 → WP-040 → WP-041 → WP-033 → WP-044 → WP-052 → WP-060 → WP-062 → WP-063 → WP-070 → WP-071 → WP-072 → WP-074 → WP-075 → WP-076 → WP-077 → WP-078 → WP-087 → WP-089 → WP-090 → WP-064.
- Client packages may run beside that Motoko chain when their file lists are disjoint.
- `package.json` / lockfile edits are serial: WP-001 then WP-003 then WP-031.
- Shared composition roots (`index.html`, `menu.js`, `index.js`) are serial. WP-061 owns the first `index.html` edit. Later packages that need that root wait: WP-043, WP-081, WP-083, WP-091, WP-030, WP-065, WP-084.
- `world/movement.js` is serial: WP-083 → WP-051 → WP-084 → WP-092. WP-052 must not edit that file; it writes a restriction helper that WP-051 already reads.
- Shared client files are serial: `khet/upload.js` WP-022 → WP-002 → WP-074 → WP-085; `khet/controller.js` WP-002 → WP-041 → WP-042; `khet/load.js` WP-001 → WP-086 → WP-042 → WP-075; `runtime/spatialAudio.js` WP-050 → WP-053 → WP-080; `social/` WP-081 → WP-080 → WP-082; `treehouse/` WP-043 → WP-032.
- Client folders named in **Must not touch** belong to another in-flight package.

## Ready to start in parallel

These packages have no unfinished dependency and disjoint file sets:

- WP-001 Draco and KTX2 GLB decode
- WP-004 Large-world distance fog where missing
- WP-005 GPU instancing coverage
- WP-010 Restrict `user_node` cycle-balance reads
- WP-050 Spatial voice cap
- WP-061 Wallet tab on the local replica

## Dependency graph

```mermaid
flowchart TB
  subgraph worlds [Worlds]
    WP001[WP-001 Draco KTX2]
    WP002[WP-002 Auto LOD]
    WP003[WP-003 MeshBVH]
    WP004[WP-004 Distance fog]
    WP005[WP-005 Instancing]
    WP006[WP-006 Horizon shell]
    WP001 --> WP002
    WP022 --> WP002
    WP001 --> WP003
    WP005 --> WP003
    WP004 --> WP006
    WP001 --> WP086[WP-086 Skeletal anim]
  end

  subgraph cycles [Cycles and results]
    WP010[WP-010 Node cycle reads]
    WP011[WP-011 Admin cycle query]
    WP012[WP-012 Client cycle guards]
    WP020[WP-020 Typed ACL]
    WP021[WP-021 Typed session]
    WP022[WP-022 Typed init]
    WP010 --> WP011 --> WP020 --> WP021 --> WP022
    WP010 --> WP012
    WP011 --> WP012
  end

  subgraph signal [Signaling]
    WP030[WP-030 STUN TURN]
    WP031[WP-031 Nostr transport]
    WP032[WP-032 Nostr handshake]
    WP033[WP-033 Bundled ICE]
    WP034[WP-034 Fallback order]
    WP061 --> WP030
    WP030 --> WP031 --> WP032 --> WP033 --> WP034
    WP043 --> WP032
    WP041 --> WP033
  end

  subgraph assets [Assets]
    WP040[WP-040 originUrl]
    WP041[WP-041 Scene manifest]
    WP042[WP-042 Hybrid fetch]
    WP043[WP-043 TreeHouse export]
    WP044[WP-044 userConfig sync]
    WP022 --> WP040 --> WP041 --> WP042
    WP002 --> WP041
    WP002 --> WP042
    WP086 --> WP042
    WP041 --> WP033
    WP033 --> WP044
    WP061 --> WP043
  end

  subgraph voice [Voice and locomotion]
    WP050[WP-050 Voice cap]
    WP051[WP-051 Fly prefs]
    WP052[WP-052 Node loco limits]
    WP053[WP-053 Voice channels]
    WP050 --> WP053
    WP061 --> WP083 --> WP051
    WP051 --> WP052
    WP044 --> WP052
    WP043 --> WP052
  end

  subgraph econ [Economics]
    WP060[WP-060 Node cap]
    WP061[WP-061 Wallet tab]
    WP062[WP-062 Cycle deposit]
    WP063[WP-063 Dissolution refund]
    WP064[WP-064 Listing fee]
    WP065[WP-065 Donations]
    WP052 --> WP060 --> WP062 --> WP063
    WP061 --> WP062
    WP061 --> WP065
    WP090 --> WP064
  end

  subgraph gov [Governance privacy directories]
    WP070[WP-070 Genesis neuron]
    WP071[WP-071 Proposals]
    WP072[WP-072 Wait-for-Quiet]
    WP073[WP-073 Reverse-gas UX]
    WP074[WP-074 vetKeys encrypt]
    WP075[WP-075 vetKeys decrypt]
    WP076[WP-076 Community directory]
    WP079[WP-079 Federated browse]
    WP063 --> WP070 --> WP071 --> WP072
    WP012 --> WP073
    WP061 --> WP073
    WP052 --> WP074
    WP002 --> WP074
    WP072 --> WP074 --> WP075
    WP042 --> WP075
    WP075 --> WP076 --> WP079
  end

  subgraph life [Lifeforms]
    WP077[WP-077 Lifeform principals]
    WP078[WP-078 Lifeform worlds]
    WP076 --> WP077 --> WP078
    WP043 --> WP078
  end

  subgraph polish [Polish]
    WP080[WP-080 Friend calling]
    WP081[WP-081 Friend messaging]
    WP082[WP-082 Asset invites]
    WP083[WP-083 Keybindings]
    WP084[WP-084 Mobile layout]
    WP085[WP-085 Mobile upload]
    WP087[WP-087 Granular ACL]
    WP088[WP-088 Scene hooks]
    WP089[WP-089 Inventory records]
    WP090[WP-090 Scarcity]
    WP091[WP-091 Agent bridge]
    WP092[WP-092 Gesture macros]
    WP032 --> WP080
    WP053 --> WP080
    WP081 --> WP080
    WP061 --> WP081
    WP043 --> WP082
    WP081 --> WP082
    WP052 --> WP084 --> WP085
    WP061 --> WP084
    WP074 --> WP085
    WP078 --> WP087 --> WP089 --> WP090
    WP003 --> WP088
    WP061 --> WP091
    WP084 --> WP092
    WP086 --> WP092
  end
```

## Package table

| Id | Title | Track | Size | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| WP-001 | Draco and KTX2 GLB decode pipeline | Worlds | M | — | ready |
| WP-002 | Automatic LOD GLB generation on upload | Worlds | M | WP-001, WP-022 | blocked |
| WP-003 | MeshBVH proximity streaming and picking | Worlds | M | WP-001, WP-005 | blocked |
| WP-004 | Large-world distance fog where missing | Worlds | S | — | ready |
| WP-005 | GPU instancing coverage for remaining repeats | Worlds | S | — | ready |
| WP-006 | Horizon shell coverage for large worlds | Worlds | S | WP-004 | blocked |
| WP-010 | Restrict `user_node` cycle-balance reads | Cycles | S | — | ready |
| WP-011 | Query-only administrator node cycle status | Cycles | S | WP-010 | blocked |
| WP-012 | Client own-node cycle queries | Cycles | S | WP-010, WP-011 | blocked |
| WP-020 | Typed Result on ACL and role mutators | Candid results | M | WP-010, WP-011 | blocked |
| WP-021 | Typed Result on session, position, signaling, `deleteKhet` | Candid results | M | WP-020 | blocked |
| WP-022 | Typed Result on `init` and upload finalize | Candid results | S | WP-021 | blocked |
| WP-030 | Multi-STUN pool and optional TURN setting | Signaling | M | WP-061 | blocked |
| WP-031 | Configurable multi-relay Nostr transport | Signaling | M | WP-030, WP-003 | blocked |
| WP-032 | Nostr WebRTC offer/answer handshake | Signaling | M | WP-031, WP-043 | blocked |
| WP-033 | Per-`user_node` bundled-ICE signaling fallback | Signaling | M | WP-032, WP-041 | blocked |
| WP-034 | Signaling fallback order, zero `administrator` load | Signaling | S | WP-033 | blocked |
| WP-040 | `originUrl` on khet metadata | Assets | M | WP-022 | blocked |
| WP-041 | Scene manifest with content hashes | Assets | M | WP-040, WP-002 | blocked |
| WP-042 | Hybrid `originUrl` fetch with TreeHouse/node fallback | Assets | M | WP-041, WP-002, WP-086 | blocked |
| WP-043 | Single-file TreeHouse export and import | Assets | M | WP-061 | blocked |
| WP-044 | Cross-device `userConfig` sync | Assets | M | WP-033 | blocked |
| WP-050 | Spatial voice cap: 20 closest within 100 m | Voice and locomotion | M | — | ready |
| WP-051 | User locomotion preferences including fly toggle | Voice and locomotion | M | WP-083 | blocked |
| WP-052 | Node locomotion method restrictions | Voice and locomotion | M | WP-051, WP-044, WP-043 | blocked |
| WP-053 | Multi-channel voice: Global, Channel, Direct | Voice and locomotion | M | WP-050 | blocked |
| WP-060 | Configurable node-creation cap on `administrator` | Economics | S | WP-052 | blocked |
| WP-061 | Wallet tab on the local replica | Economics | M | — | ready |
| WP-062 | Initial cycle deposit with `administrator` surplus | Economics | M | WP-060, WP-061 | blocked |
| WP-063 | Prepaid dissolution and remaining-cycle refund | Economics | M | WP-062, WP-052 | blocked |
| WP-064 | Recurring directory-listing fee | Economics | M | WP-090 | blocked |
| WP-065 | Wallet donations | Economics | S | WP-061 | blocked |
| WP-070 | Wait-for-Quiet genesis neuron bootstrap | Governance and privacy | M | WP-063 | blocked |
| WP-071 | Governance proposal submit and list | Governance and privacy | M | WP-070 | blocked |
| WP-072 | Voting and Wait-for-Quiet execution | Governance and privacy | M | WP-071 | blocked |
| WP-073 | Zero-crypto reverse-gas UX | Governance and privacy | M | WP-012, WP-061 | blocked |
| WP-074 | vetKeys envelope encryption for private-world blobs | Governance and privacy | M | WP-052, WP-072, WP-002 | blocked |
| WP-075 | Authorized decrypt on private-world join | Governance and privacy | M | WP-074, WP-042 | blocked |
| WP-076 | Reference community Open Directory canister | Governance and privacy | M | WP-075 | blocked |
| WP-077 | Sovereign digital lifeform principals | Lifeforms | M | WP-076 | blocked |
| WP-078 | Lifeform-owned node or TreeHouse | Lifeforms | M | WP-077, WP-043 | blocked |
| WP-079 | Federated multi-directory browse | Governance and privacy | M | WP-076 | blocked |
| WP-080 | Friend calling | Polish | M | WP-032, WP-053, WP-081 | blocked |
| WP-081 | Richer online friend messaging | Polish | M | WP-061 | blocked |
| WP-082 | Shared asset invites | Polish | M | WP-043, WP-081 | blocked |
| WP-083 | Custom keybindings | Polish | S | WP-061 | blocked |
| WP-084 | Mobile layout and touch controls | Polish | M | WP-051, WP-052, WP-061 | blocked |
| WP-085 | Mobile upload pass | Polish | S | WP-084, WP-074 | blocked |
| WP-086 | Richer skeletal avatar animation playback | Polish | M | WP-001 | blocked |
| WP-087 | Granular object visibility and permissions | Polish | M | WP-078 | blocked |
| WP-088 | Sandboxed role-gated triggers and short scene hooks | Polish | M | WP-003 | blocked |
| WP-089 | Item and inventory records | Polish | M | WP-087 | blocked |
| WP-090 | Scarcity counters for inventory items | Polish | M | WP-089 | blocked |
| WP-091 | Persistent external agent bridge for Replicants | Polish | M | WP-061 | blocked |
| WP-092 | Pre-recorded movement and gesture macros | Polish | M | WP-084, WP-086 | blocked |

## Parked / later

Do not start these unless the owner asks. They stay listed so later agents do not invent a parallel track.

| Id | Title | Track | Size | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| WP-101 | User-made in-world UI panels | Parked | L | WP-084, WP-088 | parked |
| WP-102 | Standalone headless TreeHouse server | Parked | L | WP-043, WP-034 | parked |
| WP-103 | Friend-only persistent offline DMs | Parked | L | WP-075, WP-081 | parked |
| WP-104 | `cardinal` world balancing and lifeform orchestration | Parked | L | WP-078 | parked |
| WP-105 | Additional Library management functions | Parked | M | — | parked |

## How to execute a package

1. Branch from latest `dev`. Open one PR into `dev`.
2. Follow the package Goal, Scope, and Must-not-touch lists.
3. Add the unit tests and E2E specs/tags named in Acceptance criteria. Update `e2e/affected-map.json` when new source folders appear.
4. Candid changes update `.did` files and client bindings together.
5. Mark the package `done` in this table in the same PR that finishes it.
6. Stop and ask the owner before any mainnet deploy, wallet funding with real ICP, or paid directory listing.

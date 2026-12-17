# Scrum Poker specification

Product and stack decisions for the rewrite. See the [glossary](../GLOSSARY.md) for terminology and the [architecture decisions](./adr) for technical context.

## Doop canvas

The [Doop canvas](https://doop.ktj.app/c/XuhDH-jmx9) defines the layout, spacing, tokens, states, copy, and keyboard shortcuts for each screen and component.

- On the **Scrum Poker** page, use Direction B (“Precision instrument”). Each screen has a dark (`tech`) and light (`tech-light`) variant.
  - B1. Home
  - B1b. Create room
  - B2. Join from a link
  - B3. Voting open
  - B4 and B4b. Results
  - B5. Mobile with “Be right back”
- The **Components** page includes AppHeader, ActionButton, Kbd, RoomCodeField, InputField, RoleOption, VoteKey, ParticipantTile, MemberRow, Metric, VoteProgress, ConsensusScale, StatusToggle, AwayToggle, SegmentOption, TopicField, StatusPill, and Icon (Phosphor bold).
- The canvas guides cover the room flow and roles, and the Scrum Poker redesign.
- The `tech` and `tech-light` tokens populate the shadcn CSS variables. The default values and `light` theme belong to the discarded Direction A felt design.
- Before implementing a screen, read the Doop frame with `get_frame` or `get_frame_screenshot` and compare the implementation with the frame screenshot.

### Changes to the canvas

These decisions came after the canvas design. Update the Doop designs before implementing these changes so the canvas stays current.

1. **Role permissions.** Spectators can reveal (R), start a new round (N), edit the topic (T), and change the deck. Any participant can copy a topic link or open it. Voters can mark “I have a question” only while voting is open; after the reveal they keep only “Be right back.”
2. **Role names.** Use “Voter” and “Spectator.” Use “Spectator” wherever the canvas refers to leading or watching a round.
3. **Room codes.** Use six characters. The canvas shows ten.
4. **Disconnected status.** Show it on ParticipantTile and MemberRow. Include “Remove from room.”
5. **Reconnecting notice.** Show “Reconnecting…” during a sustained drop.
6. **Controls.** Include mute (M) and a keyboard shortcuts sheet (?).
7. **Return link.** Show “Return to room ABC234” on the home page when applicable.
8. **Unanimity.** Give unanimous results a distinct moment.

## Stack

- **TanStack Start** (React 19) in one app at the repository root.
- **Bun** for install, scripts, and tests (`bun test`). Production runs on **Cloudflare Workers**.
- **shadcn** with **Base UI**, the **vega** style, and theme tokens from the canvas.
- **Zustand** maintains the `room` store from authoritative WebSocket snapshots and persists the `prefs` store on the device. A vote appears optimistically and reconciles with the next snapshot.
- **TanStack Hotkeys 1.0** (`@tanstack/react-hotkeys`) handles shortcuts.
- **Motion** (`motion/react`) handles animation, with CSS and WAAPI for details.
- Each room lives in a Durable Object. See [ADR 0003](./adr/0003-durable-object-rooms-with-websockets.md) for real-time transport and persistence.
- Deploy with `cf deploy` using `cloudflare.config.ts`. Deploy only from `main`. The rewrite plan retired `staging` after merging `rewrite`.
- The interface is in English. Internationalization is planned for a later phase.
- Each device has a persistent ID. Joining a room requires no account.

## Rooms

- **URLs.** Room links use `/s/$code`. Create a room at `/create`. The historical creation URL `/criar` redirects there.
- **Room code.** Six case-insensitive characters, excluding 0/O and 1/l/I.
- **Deck.** The creator chooses a maximum of 8, 13, 20, 40, or 100. Inside the room, only spectators can change the deck. A change opens a new round and clears the votes.
- **Reveal.** A spectator reveals manually. A warning above the button identifies pending votes. The spectator can still reveal.
- **I have a question.** Casting a vote clears this status.
- **Expiration.** A room expires 12 hours after the latest action.
- **Unanimity.** At least two votes were cast and all match. This result has a dedicated sound and animation.

## Device preferences

Keep the display name, last role, last room name, last deck, theme, mute, volume, most recent room, and persistent device ID.

- A device with a saved name joins from a link directly with that name and role. On the first visit the user sees the B2 form. Profile changes in the room update saved preferences.
- The creation form prefills the last room name, deck, and role. Submit with a click or Enter.
- The theme follows the system until the user chooses one.
- The home page offers a return link while the last room exists.

## Resilience

- Each room lives in its Durable Object's SQLite storage and survives deployment, hibernation, and server restarts.
- The **disconnected** indicator appears after 10 seconds without a connection. The participant retains their place and vote and stops counting as pending. They leave when they choose “Leave,” another participant removes them, or the room expires.
- The client sends `ping` every 15 seconds. Cloudflare replies with `pong` without waking the object. After 35 seconds without a reply, the client reconnects.
- Returning to a visible tab (`visibilitychange`) probes the connection. Network recovery (`online`) and leaving the back-forward cache (`pageshow`) reconnect immediately. Reconnecting gets a full snapshot. A notice appears if reconnection takes a moment.
- Offline actions queue on the device and resend on reconnect. Each includes an ID for deduplication and a round ID. The server discards actions targeting an obsolete round.
- If the server loses an active room, the first client to reconnect recreates it with the same code, name, deck, and topic. Voting restarts with a clean round.

## Keyboard shortcuts

Shortcuts are disabled while a text field has focus. Keys follow the canvas.

| Key | Action |
|---|---|
| `1`–`9` | Vote for the card at that position in the deck |
| `Esc` | Clear your vote |
| `D` | I have a question |
| `A` | Be right back |
| `R` | Reveal (spectator) |
| `N` | New round |
| `T` | Edit the topic (spectator) |
| `M` | Toggle mute |
| `H` | Open round history |
| `?` | Open keyboard shortcuts |

## Animation

Follow the animation skills (animate, motion-react, css-animations, animation-accessibility, animation-performance). Every animation respects `prefers-reduced-motion`. Use the motion-brief skill before implementing a major animation and record the brief under `docs/motion/`.

1. [Joining a room](./motion/joining-a-room.md).
2. [Voting](./motion/voting.md), including the selected card and the local participant's tile.
3. [Reveal](./motion/reveal.md), including the card flips, metrics, and ConsensusScale.
4. [Unanimity](./motion/unanimity.md), with a distinct visual and audio cue.
5. [New round](./motion/new-round.md).

## Sound

- The [uisfx](https://uisfx.com) **Minimal** pack synthesizes cues in the browser through Web Audio. The app has no audio files or external audio requests.
- Sound starts on at low volume. The mute toggle (M) and volume persist on the device.

| Sound | When it plays | uisfx cue |
|---|---|---|
| `joined` | A participant joins the room | `notification` |
| `own-vote` | You vote | `select` |
| `everyone-voted` | The last pending voter votes | `complete` |
| `reveal` | A spectator reveals the round | `open` |
| `unanimity` | A spectator reveals a unanimous result | `achievement` |
| `new-round` | A participant starts a round or a spectator changes the deck | `start` |

Other participants' individual votes, questions, and away status changes are silent.

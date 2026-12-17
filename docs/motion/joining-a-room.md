Draft based on decisions made without an interview. Review with Kayo.

# Joining a room

- **Trigger and purpose** — the active room enters when the connection is ready for participation.
- **Motion** — the room body rises 6 px from 0.6 opacity over 200 ms with ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. The header stays in place. There is no stagger.
- **Interruption** — leaving immediately unmounts the room. Updates and reconnects that keep the screen mounted do not replay the entrance.
- **Reduced motion** — the room body appears in its final position immediately.
- **Performance** — animate transform and opacity without measuring layout.

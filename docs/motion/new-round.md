Draft based on decisions made without an interview. Review with Kayo.

# New round

- **Trigger and purpose** — a new round ID reopens voting, including after a deck change.
- **Motion** — the grid indicators and mobile progress rise 4 px from 0.65 opacity over 160 ms with ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. There is no stagger. Results clear immediately.
- **Interruption** — a new transition replaces the previous one. Voting is available as soon as the round opens.
- **Reduced motion** — update the indicators and progress immediately.
- **Performance** — animate only transform and opacity in regions without interactive controls.

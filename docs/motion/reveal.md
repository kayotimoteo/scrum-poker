Draft based on decisions made without an interview. Review with Kayo.

# Reveal

- **Trigger and purpose** — when the snapshot changes from open to revealed, cards flip to connect each vote with its voter before the aggregate results appear.
- **Motion** — cards with a vote rotate 180° about the Y axis in grid order. Each flip takes 200 ms. Stagger the first eight cards by 35 ms and flip the rest with the eighth card. The metrics enter after the last card, and ConsensusScale follows 40 ms later. Each entrance rises 6 px and fades in over 180 ms. All transitions use ease-out `cubic-bezier(0.23, 1, 0.32, 1)`.
- **Interruption** — a new round cancels the sequence and reopens voting. Anyone joining after the reveal sees the final state. Updates within the same round do not replay the reveal.
- **Reduced motion** — show cards, metrics, and scale immediately.
- **Performance** — both card faces occupy the same grid cell. Animate only transform and opacity. The capped stagger keeps the effect brief in large rooms.

Draft based on decisions made without an interview. Review with Kayo.

# Unanimity

- **Trigger and purpose** — revealing at least two matching votes highlights unanimity once per round.
- **Motion** — after ConsensusScale enters, the badge scales from 0.96 to 1. A subtle highlight sweeps across it once. The badge enters over 220 ms and the sweep takes 480 ms, both with ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. There is no stagger.
- **Interruption** — leaving or starting a new round cancels the effect. Anyone joining after the reveal sees the static badge.
- **Reduced motion** — show the badge immediately without the sweep.
- **Performance** — animate transform and opacity on the badge and its clipped pseudo-element.

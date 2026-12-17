Draft based on decisions made without an interview. Review with Kayo.

# Voting

- **Trigger and purpose** — choosing another card with a click or shortcut immediately highlights the card and updates the voter's own tile. The server remains the source of the confirmed vote.
- **Motion** — the selected card rises 4 px and settles over 120 ms with ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. The voter's tile or row indicator rises 2 px and fades from 0.65 to 1 over 120 ms. There is no stagger.
- **Interruption** — the card transitions from its current position. Another choice replaces the indicator animation. Clearing the vote updates the interface immediately.
- **Reduced motion** — update selection and indicator without movement.
- **Performance** — CSS interpolates transform and opacity. Semantic and visual selection update in the same render as the optimistic vote.

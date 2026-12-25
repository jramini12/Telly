# Telly design rules

Two screens, one game. The TV is watched from a sofa three metres away. The phone is held in one hand by someone aged 6 to 80 who is mostly looking at the TV.

## References

| # | Reference | Take | Don't take |
|---|---|---|---|
| 1 | `references/ref-1.webp` Word Game Leaderboard | violet to magenta ground, photos in thick white rings, slanted heavy lettering, the 1-2-3 podium | coins, points, fake levels |
| 2 | `references/ref-2.webp` Party Animal | soft clay 3D objects, one saturated colour filling a whole screen, white pill buttons | the animal characters |
| 3 | `references/ref-3.webp` Now Trending | thick dark outlines, hard offset shadows with no blur, sunburst rays | tilted body copy, halftone behind text |

## The one bold idea
**On your turn your phone fills with your colour.** Off turn it is violet and quiet. You can tell across the room whose go it is by whose phone is lit up. Everything else on the phone stays plain so this lands.

## Composition
- **TV back:** violet to magenta ground, slow sunburst behind the board. **Middle:** the 3D board, always the largest thing. **Front:** a rail on the right with whose turn it is and everyone's place.
- **Lobby on the TV:** every game in a grid on the left with the chosen one in `sun`, joining on the right. People must never have to wonder what else there is.
- **Party games on the TV:** no rail. The question fills the top, everyone stands along the bottom on a column in their colour that rises with their score. At the end the columns become the podium.
- **TV safe area:** nothing important within 4vmin of an edge (TVs crop).
- **Phone:** one column, centred, one primary button in the bottom third where a thumb reaches. Nothing scrolls during play. The host's game list is the only thing that scrolls.
- Must hold at 375 px wide and 667 px tall with no scroll in play, and at 1920x1080 on the TV.

## Colour

| Token | Value | Meaning |
|---|---|---|
| `night` | `#2B0B70` | top of the ground |
| `plum` | `#5A1390` | panels on the ground |
| `magenta` | `#A8328F` | bottom of the ground |
| `ink` | `#16062F` | outlines, hard shadows, text on light |
| `paper` | `#FFFFFF` | rings, text on violet, cards |
| `sun` | `#FFC93C` | the primary action, one per view |
| `player` | per seat | that player only, never decoration |

White text sits on `night`, `plum` or `magenta` (4.5:1 or better). Text on `sun`, `paper` or a player colour is always `ink`. A player is never identified by colour alone: name or photo goes with it.

## Surfaces
- Outline 3px `ink` on phone, 0.35vmin on TV. Hard shadow `0 5px 0 ink`. No blurred shadows, no glass.
- Radii: 28px cards, full pills for buttons, circles for people.

## Type
- **Display:** Kanit 900 italic. Turn announcements, game name, PIN, dice results. Sentence case.
- **Body:** Figtree 500/700.
- **Persian and Arabic names:** Vazirmatn, as the fallback in both stacks.
- TV text is never below 2.4vmin. Numbers that change use `tabular-nums`.

## 3D
- Clay: high roughness, soft shadows, rounded edges, warm key light. No chrome, no glassy materials.
- Pieces are a fat base in the player's colour with their photo on an upright round medallion that always faces the sofa.
- A move is readable: dice settle, then one hop per square, then the slide or climb.

## Motion
| Token | Value | Use |
|---|---|---|
| press | 90ms | button drops onto its shadow |
| move | 260ms spring | turn change, list reorder |
| hop | 260ms per square | pieces |
| slide | 1000ms | snakes and ladders |

Reduced motion: no camera drift, sunburst still, pieces glide without hopping, dice shows its result without tumbling, no confetti.

## Accessibility
The TV animates and plays sound unless someone turns it off there. Phones follow their own reduced-motion setting. Landmarks, one `h1` per screen, visible focus ring (white on violet, `ink` on a player colour), 44px targets (72px for the roll button), turn changes announced with `aria-live`, zoom never disabled.

## Copy
Plain and short. Say what to do: "Roll the dice", "Your turn". No em dashes, no hype.

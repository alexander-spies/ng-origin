# ng-origin color palette

| Name             | Role                              | HEX       | RGB           |                        Contrast against intended background |
| ---------------- | --------------------------------- | --------- | ------------- | ----------------------------------------------------------: |
| Origin Magenta   | Brand mark, outline, focus        | `#FF00C8` | 255, 0, 200   | 3.45:1 on `#FFFFFF`; 5.48:1 on `#0D1117` (non-text graphic) |
| Origin Ink       | Light-theme text and icon strokes | `#1A1A1A` | 26, 26, 26    |                                        17.40:1 on `#FFFFFF` |
| Canvas Light     | Light canvas                      | `#FFFFFF` | 255, 255, 255 |                                                  Background |
| Canvas Dark      | Dark canvas                       | `#0D1117` | 13, 17, 23    |                                                  Background |
| Surface Dark     | Toast / dark component surface    | `#1A1A1A` | 26, 26, 26    |                                                     Surface |
| Text Light       | Dark-theme text                   | `#F5F2F7` | 245, 242, 247 |                                        17.06:1 on `#0D1117` |
| Muted Light      | Secondary light-theme text        | `#625D69` | 98, 93, 105   |                                         6.38:1 on `#FFFFFF` |
| Muted Dark       | Secondary dark-theme text         | `#A7A0B2` | 167, 160, 178 |                                         7.49:1 on `#0D1117` |
| Trace Blue       | Light-theme secondary accent      | `#2166B2` | 33, 102, 178  |                                         5.82:1 on `#FFFFFF` |
| Trace Blue Light | Dark-theme secondary accent       | `#63B3ED` | 99, 179, 237  |                                         8.29:1 on `#0D1117` |
| Success Light    | Success state                     | `#16835D` | 22, 131, 93   |                                         4.73:1 on `#FFFFFF` |
| Success Dark     | Success state                     | `#36C28A` | 54, 194, 138  |                                         8.33:1 on `#0D1117` |
| Error Light      | Error state                       | `#C6284B` | 198, 40, 75   |                                         5.52:1 on `#FFFFFF` |
| Error Dark       | Error state                       | `#FF6B81` | 255, 107, 129 |                                         6.91:1 on `#0D1117` |

Contrast ratios use the WCAG relative-luminance formula. Text pairings listed above meet WCAG AA (4.5:1). Magenta is reserved for large graphical elements / outlines; do not use it for normal-sized text on white (3.45:1).

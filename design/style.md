# Blockgame Design System

## MASTER STYLE

- **Background gradient**: `#1E1B4B` (top) to `#0F172A` (bottom)
- **Frosted glass panel**:
  - Fill: `rgba(255, 255, 255, 0.10)`
  - Border: `1.5px` light (`rgba(255, 255, 255, 0.25)`)
  - Corner radius: `28`
- **Typography**:
  - Font family: Nunito / Baloo rounded geometric sans-serif
  - Text color: White (`#FFFFFF`)
  - Headings: Uppercase with letter spacing
- **Buttons**:
  - **Primary button**: Pill shape, amber gradient `#FBBF24` to `#F59E0B`, dark navy text `#0F172A`
  - **Secondary button**: Pill shape, frosted glass fill (`rgba(255, 255, 255, 0.10)`), light border (`rgba(255, 255, 255, 0.25)`), white text (`#FFFFFF`)
  - **Destructive button**: Pill shape, coral `#F43F5E`, white text (`#FFFFFF`)
- **Economy & Progression**:
  - **Coin**: Gold `#FACC15`
  - **Stars**: Earned gold `#FACC15` / empty dark slate `#475569`

## OBJECT GLOSSARY

| Object | Visual Role | Color Token(s) |
| :--- | :--- | :--- |
| **Block** | Player rolling 1x1x2 cuboid | `#F59E0B` |
| **Normal tile** | Standard walkable floor tile | Top `#CBD5E1` / Side `#64748B` |
| **Fragile tile** | Collapses under a standing block | `#D6A56B` |
| **Goal** | Target square where block must stand to win | Cyan-white `#E0F2FE` / `#22D3EE` |
| **Soft switch** | Triggered by any contact (standing, lying, or cube) | `#38BDF8` |
| **Heavy switch** | Triggered only by a standing block | `#F43F5E` |
| **Bridge** | Retractable floor segments toggled by switches | `#14B8A6` |
| **Splitter** | Splits standing block into two 1x1 cubes | `#8B5CF6` |
| **Cubes** | Two independent 1x1 split cubes | `#22D3EE` |

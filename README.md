# 14th November ★ — Long-Distance Photo Booth

A digital photo booth built for two people anywhere in the world — shoot asynchronously via link or side-by-side in **Live Together** mode.

## Features

- **Async Link Booth (`/?b=<id>`):** Person 1 captures their half, sends the link or scannable **QR code**, and Person 2 matches every pose from their room with a subtle seam ghost alignment guide.
- **Live Together Mode (`/?live=<id>`):** Connect two cameras in real time over WebRTC + instant snapshot fallback, count down together simultaneously, and print the merged strip on both screens.
- **Flexible Grid Layouts & Combinations:** Choose `2×4`, `2×3`, `2×2`, `4×2`, `4×4`, or `1×4`, frame ratios (`1:1`, `3:4`, `4:3`), and arrangements (`Side / Side`, `Alternate`, `Checker`, `Top / Bottom`) from the **GRID LAYOUT** dropdown.
- **Camera Controls:** `3s` / `5s` / `10s` timer presets, manual **SNAP NOW** trigger, and **Single-Frame Retake** on any photo.
- **Final Touches & Export:**
  - **7 Filters** (`Original B&W` default, `Normal` color, `Cool B&W`, `Dreamy Color`, `Warm Film`, `Vintage Flash`, `90s Sepia`)
  - **7 Frame Styles** (`Torn Paper`, `Classic Dark`, `Smooth Cream`, `Pastel Pink`, `Baby Blue`, `Gingham`, `35mm Film`)
  - **Draggable Stickers & Custom Footer Note**
  - **Silver Photo-Booth Printer Animation**, **Live Motion Preview**, **High-Res PNG**, and **Animated GIF Strip Export**.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Sessions and live rooms are stored locally in `.booth-sessions/` with zero external configuration needed.

## Deploying Globally (Vercel + Supabase)

1. Push this project to GitHub and import it on [Vercel](https://vercel.com) (free hobby tier works).
2. Create a free project on [Supabase](https://supabase.com) and create a Storage bucket named `booth-photos`.
3. Add these Environment Variables in Vercel (or `.env.local`):
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_BUCKET=booth-photos
   ```
4. Redeploy — you now have a public `https://` URL ready to share worldwide!

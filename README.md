# other half ★ — Long-Distance Photo Booth

A 4×2 black-and-white digital photo booth where two people anywhere in the world create one shared photo strip together.

## How It Works

1. **First Half (`/`):** Click **START PHOTO BOOTH**, strike 4 poses with a 5-second countdown per shot, and get a shareable link (`/?b=<id>`).
2. **Second Half (`/?b=<id>`):** Your friend opens the link, sees your 4 poses in the left column, matches each pose in real time on a 5-second timer, and clicks **PRINT OUR STRIP**.
3. **Printer Reveal & Export:** The finished 8-frame strip slides out of the silver photo-booth dispenser with torn paper edges and exports as a high-resolution PNG.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Sessions are stored locally in `.booth-sessions/` with zero external setup required.

> Note: Web browsers require `HTTPS` (or `localhost`) for camera access (`getUserMedia`). When sharing across different phones/laptops, deploy to Vercel or use an HTTPS tunnel.

## Deploying Globally (Vercel + Supabase Storage)

1. Create a free project on [Supabase](https://supabase.com) and create a Storage bucket named `booth-photos`.
2. Add these environment variables in Vercel (or `.env.local`):
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_BUCKET=booth-photos
   ```
3. Deploy with Vercel (`vercel` or Git integration).

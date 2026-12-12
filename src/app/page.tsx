import { BoothExperience } from "@/components/BoothExperience";
import { LiveBoothExperience } from "@/components/LiveBoothExperience";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    b?: string | string[];
    live?: string | string[];
  }>;
}) {
  const params = await searchParams;

  const rawLive = Array.isArray(params.live) ? params.live[0] : params.live;
  const liveRoomId = rawLive?.trim() || null;

  if (liveRoomId) {
    return <LiveBoothExperience roomId={liveRoomId} />;
  }

  const rawId = Array.isArray(params.b) ? params.b[0] : params.b;
  const sessionId = rawId?.trim() || null;

  return <BoothExperience initialSessionId={sessionId} />;
}

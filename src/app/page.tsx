import { BoothExperience } from "@/components/BoothExperience";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawId = Array.isArray(params.b) ? params.b[0] : params.b;
  const sessionId = rawId?.trim() || null;

  return <BoothExperience initialSessionId={sessionId} />;
}

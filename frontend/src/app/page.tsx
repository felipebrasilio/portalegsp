import { HomeGateway } from "@/components/home-gateway";
import { getLatestSyncUpdate } from "@/lib/company-qsa";
import { getDashboardOverview } from "@/lib/queries-eg";
import { getInvestigativeStories } from "@/lib/queries-extra";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const { kpis, custodyBreakdown } = getDashboardOverview();
  const stories = getInvestigativeStories();
  const latestSyncUpdate = getLatestSyncUpdate();

  return (
    <HomeGateway
      kpis={kpis}
      stories={stories}
      custodyBreakdown={custodyBreakdown}
      latestSyncUpdate={latestSyncUpdate}
    />
  );
}

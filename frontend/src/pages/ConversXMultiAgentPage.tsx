import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { MultiAgentChat } from "@/components/dashboard/MultiAgentChat";

const ConversXMultiAgentPage = () => {
  return (
    <DashboardLayout
      title="ConversX Advisor - Multi Agent"
      subtitle="Coordinate insights from multiple virtual advisors in a single conversation"
    >
      <div className="animate-fade-in">
      <MultiAgentChat />
      </div>
    </DashboardLayout>
  );
};

export default ConversXMultiAgentPage;
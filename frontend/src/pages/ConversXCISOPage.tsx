import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { CISOAdvisorChat } from "@/components/dashboard/CISOAdvisorChat";

const ConversXCISOPage = () => {
  return (
    <DashboardLayout
      title="ConversX Advisor - CISO"
      subtitle="Dedicated CISO virtual advisor conversation"
    >
      <div className="animate-fade-in">
        <CISOAdvisorChat />
      </div>
    </DashboardLayout>
  );
};

export default ConversXCISOPage;


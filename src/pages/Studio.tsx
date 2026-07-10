import { useEffect, useState, lazy, Suspense } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import XSidebar from "@/components/layout/XSidebar";
import XBottomNav from "@/components/layout/XBottomNav";
import BuildsView from "@/components/builds/BuildsView";
import CreateFlow from "@/components/create/CreateFlow";
import AssistantPanel from "@/components/layout/AssistantPanel";
import { useIsMobile } from "@/hooks/use-mobile";
import NativeBridgeLogo from "@/components/layout/NativeBridgeLogo";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Hexagon, Bell, User } from "lucide-react";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";

const AnalyticsDashboard = lazy(() => import("@/components/analytics/AnalyticsDashboard"));

const Studio = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeNav = searchParams.get("view") || "create";
  const isMobile = useIsMobile();
  const [authChecked, setAuthChecked] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) navigate("/auth");
      setAuthChecked(true);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) navigate("/auth");
      setAuthChecked(true);
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleNavClick = (item: string) => {
    if (item === "agent") {
      setShowAssistant(!showAssistant);
      return;
    }
    if (item === "assistant") {
      setShowAssistant(!showAssistant);
      return;
    }
    setSearchParams({ view: item });
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }

  const renderCenterContent = () => {
    switch (activeNav) {
      case "builds":
        return <BuildsView />;
      case "analytics":
        return (
          <Suspense fallback={<div className="flex items-center justify-center h-full"><Loader2 className="animate-spin text-primary" size={24} /></div>}>
            <AnalyticsDashboard />
          </Suspense>
        );
      case "plugins":
        return (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
            <Hexagon size={48} className="text-muted-foreground mb-4" />
            <h2 className="text-xl font-bold text-foreground mb-2">Plugins</h2>
            <p className="text-sm text-muted-foreground">Plugin management is available during the build review step</p>
          </div>
        );
      case "notifications":
        return (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
            <Bell size={48} className="text-muted-foreground mb-4" />
            <h2 className="text-xl font-bold text-foreground mb-2">Notifications</h2>
            <p className="text-sm text-muted-foreground">No notifications yet</p>
          </div>
        );
      case "profile":
        return (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
            <User size={48} className="text-muted-foreground mb-4" />
            <h2 className="text-xl font-bold text-foreground mb-2">Profile</h2>
            <p className="text-sm text-muted-foreground">Profile settings coming soon</p>
          </div>
        );
      case "home":
      case "create":
      default:
        return <CreateFlow />;
    }
  };

  return (
    <div className="flex bg-background min-h-screen">
      {!isMobile && (
        <div className="shrink-0">
          <XSidebar activeItem={activeNav} onItemClick={handleNavClick} />
        </div>
      )}

      {isMobile && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md h-[53px] flex items-center justify-between px-4">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-[hsl(var(--success))] flex items-center justify-center">
            <span className="text-xs font-bold text-primary-foreground">D</span>
          </div>
          <NativeBridgeLogo size={28} />
          <button className="p-2">
            <span className="text-foreground text-lg">⚙️</span>
          </button>
        </div>
      )}

      {/* Main content area with optional AI panel */}
      {showAssistant && !isMobile ? (
        <ResizablePanelGroup direction="horizontal" className="flex-1 min-w-0">
          <ResizablePanel defaultSize={60} minSize={40}>
            <main className="h-screen overflow-y-auto">
              {renderCenterContent()}
            </main>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={40} minSize={25} maxSize={55}>
            <div className="h-screen">
              <AssistantPanel onClose={() => setShowAssistant(false)} />
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <main className={`flex-1 min-w-0 ${isMobile ? "pt-[53px] pb-[53px]" : ""}`}>
          {renderCenterContent()}
          {/* Mobile: full-screen assistant overlay */}
          {showAssistant && isMobile && (
            <div className="fixed inset-0 z-50 bg-background pt-[53px] pb-[53px]">
              <AssistantPanel onClose={() => setShowAssistant(false)} />
            </div>
          )}
        </main>
      )}

      {isMobile && (
        <XBottomNav activeItem={activeNav} onItemClick={handleNavClick} />
      )}
    </div>
  );
};

export default Studio;

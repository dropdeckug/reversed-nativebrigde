import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Plus, FolderOpen, Search, Moon, Sun, HelpCircle, Bell, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProjectCard from "@/components/projects/ProjectCard";
import NativeBridgeLogo from "@/components/layout/NativeBridgeLogo";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useTheme } from "@/hooks/useTheme";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { User, Settings, CreditCard, LogOut, ExternalLink } from "lucide-react";

interface Project {
  id: string;
  name: string;
  framework: string;
  engine: string;
  platforms: string[];
  plan: string;
  created_at: string;
  updated_at: string;
}

const Projects = () => {
  const navigate = useNavigate();
  const { theme, toggle: toggleTheme } = useTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ display_name: string | null; avatar_url: string | null; email: string | null } | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, email")
        .eq("id", session.user.id)
        .single();
      if (profile) setUser(profile);
      fetchProjects();
    };
    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      if (!session) navigate("/auth");
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  const fetchProjects = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("projects")
      .select("*")
      .order("updated_at", { ascending: false });
    if (!error && data) {
      setProjects(
        data.map((p) => ({
          ...p,
          platforms: Array.isArray(p.platforms) ? p.platforms : JSON.parse((p.platforms as string) || "[]"),
        })) as Project[]
      );
    }
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete project");
    } else {
      setProjects((prev) => prev.filter((p) => p.id !== id));
      toast.success("Project deleted");
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const initials = (user?.display_name || user?.email || "U")[0].toUpperCase();
  const displayOrg = user?.display_name || user?.email?.split("@")[0] || "Personal";

  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Supabase-style top navbar */}
      <header className="sticky top-0 z-50 flex h-12 items-center border-b border-border bg-card">
        <button
          onClick={() => navigate("/projects")}
          className="flex items-center justify-center h-full w-12 border-r border-border hover:bg-muted/50 transition-colors"
        >
          <NativeBridgeLogo size={20} />
        </button>

        <div className="flex items-center h-full border-r border-border">
          <button className="flex items-center gap-1.5 px-3 h-full text-sm text-foreground hover:bg-muted/50 transition-colors">
            <span className="truncate max-w-[120px]">{displayOrg}</span>
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 rounded-[3px] font-normal uppercase tracking-wider">
              Free
            </Badge>
          </button>
        </div>

        <div className="ml-auto flex items-center h-full">
          <button className="flex items-center gap-1.5 px-3 h-full text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border">
            <MessageSquare size={14} />
            <span className="hidden sm:inline text-xs">Feedback</span>
          </button>
          <button className="flex items-center gap-1.5 px-3 h-full text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border">
            <Search size={14} />
            <span className="hidden sm:inline text-xs text-muted-foreground">Search...</span>
            <kbd className="hidden sm:inline ml-1 text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-[3px] border border-border">
              ⌘K
            </kbd>
          </button>
          <button className="flex items-center justify-center w-10 h-full text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border">
            <HelpCircle size={15} />
          </button>
          <button className="flex items-center justify-center w-10 h-full text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border relative">
            <Bell size={15} />
          </button>
          <button
            onClick={toggleTheme}
            className="flex items-center justify-center w-10 h-full text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border"
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center justify-center w-10 h-full hover:bg-muted/50 transition-colors border-l border-border">
              {user?.avatar_url ? (
                <img src={user.avatar_url} className="h-6 w-6 rounded-full" alt="" />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground text-xs font-medium">
                  {initials}
                </div>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-[4px]">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium text-foreground truncate">
                  {user?.display_name || user?.email}
                </p>
                {user?.email && user?.display_name && (
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                )}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="rounded-[3px]">
                <User size={14} className="mr-2" /> Account
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-[3px]">
                <Settings size={14} className="mr-2" /> Preferences
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-[3px]">
                <CreditCard size={14} className="mr-2" /> Billing
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="rounded-[3px]">
                <ExternalLink size={14} className="mr-2" /> Documentation
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive rounded-[3px]">
                <LogOut size={14} className="mr-2" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-6 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-xl font-semibold text-foreground">Projects</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Select a project or create a new one to get started.
            </p>
          </div>
          <Button onClick={() => navigate("/project/new")} className="rounded-[4px]" size="sm">
            <Plus size={14} className="mr-1.5" />
            New project
          </Button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-[4px] border border-border bg-card p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-[4px]" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded-[3px]" />
                  <Skeleton className="h-5 w-12 rounded-[3px]" />
                </div>
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[6px] bg-muted mb-4">
              <FolderOpen size={24} className="text-muted-foreground" />
            </div>
            <h2 className="text-base font-semibold text-foreground mb-1">No projects yet</h2>
            <p className="text-sm text-muted-foreground mb-6 max-w-sm">
              Create your first project to start building native apps from your web codebase.
            </p>
            <Button onClick={() => navigate("/project/new")} className="rounded-[4px]">
              <Plus size={14} className="mr-1.5" />
              New project
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onClick={() => navigate(`/project/${project.id}`)}
                onDelete={() => handleDelete(project.id)}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Projects;

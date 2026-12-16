import { useState } from 'react';
import { Outlet, matchPath, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { ARIA, LABEL } from '../../shared/copy/copy';
import { useFocusMainHeadingOnRouteChange } from '../../shared/hooks/useFocusMainHeading';
import { IconButton } from '../../shared/ui/icon-button';
import { SideDrawer } from '../../shared/ui/dialog';
import { ThemeToggle } from '../../shared/ui/theme-toggle';
import { useWorkspaces } from '../../features/workspaces/hooks/useWorkspaces';
import { useActiveWorkspaceId, setActiveWorkspaceId } from '../../features/workspaces/hooks/useActiveWorkspace';
import { AiStatusPill } from './ai-status-pill';
import { ShellNav } from './shell-nav';

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const storedActiveId = useActiveWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useFocusMainHeadingOnRouteChange(location.pathname);

  const routeParams = matchPath('/w/:workspaceId/*', location.pathname)?.params;
  const currentWorkspaceId = routeParams?.workspaceId ?? storedActiveId;
  const workspaces = workspacesQuery.data?.workspaces ?? [];
  const currentWorkspace = workspaces.find((workspace) => workspace.id === currentWorkspaceId);
  const topBarName = currentWorkspace?.displayName ?? currentWorkspaceId ?? 'Beez';

  const switchWorkspace = (workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
    navigate(`/w/${workspaceId}/today`);
  };

  return (
    <div className="relative min-h-screen bg-surface text-ink">
      <div className="app-atmosphere" aria-hidden="true" />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[70] focus:rounded-[var(--radius-sm)] focus:border focus:border-line focus:bg-raised focus:px-4 focus:py-2 focus:type-body focus:shadow-[var(--shadow-overlay)]"
      >
        {LABEL.skipToContent}
      </a>

      <aside className="sidebar-surface fixed inset-y-0 left-0 z-20 hidden w-[264px] border-r border-line xl:flex xl:flex-col">
        <ShellNav
          currentWorkspaceId={currentWorkspaceId}
          onNavigate={() => setDrawerOpen(false)}
          onSwitchWorkspace={switchWorkspace}
        />
      </aside>

      <div className="relative z-10 flex min-h-screen min-w-0 flex-col xl:pl-[264px]">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-3 backdrop-blur-xl xl:hidden">
          <IconButton label={ARIA.navMenu} onClick={() => setDrawerOpen(true)}>
            <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
          <span className="type-body min-w-0 flex-1 truncate font-semibold">{topBarName}</span>
          <AiStatusPill />
          <ThemeToggle />
        </header>

        <main id="main" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-[1040px] px-4 py-6 md:px-8 md:py-9 xl:px-10 xl:py-10">
            <div key={location.pathname} className="page-enter">
              <Outlet />
            </div>
          </div>
        </main>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={LABEL.navigation}
        side="left"
        closeLabel={ARIA.overlayClose}
        className="max-w-[290px]"
      >
        <ShellNav
          currentWorkspaceId={currentWorkspaceId}
          onNavigate={() => setDrawerOpen(false)}
          onSwitchWorkspace={switchWorkspace}
        />
      </SideDrawer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Outlet, matchPath, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import { ARIA, copy, LABEL } from '../../shared/copy/copy';
import { useFocusMainHeadingOnRouteChange } from '../../shared/hooks/useFocusMainHeading';
import { IconButton } from '../../shared/ui/icon-button';
import { SideDrawer } from '../../shared/ui/dialog';
import { ThemeToggle } from '../../shared/ui/theme-toggle';
import { FullscreenToggle } from '../../shared/ui/fullscreen-toggle';
import { useWorkspaces } from '../../features/workspaces/hooks/useWorkspaces';
import { useActiveWorkspaceId, setActiveWorkspaceId } from '../../features/workspaces/hooks/useActiveWorkspace';
import { SearchPalette } from '../../features/search/ui/search-palette';
import { AiStatusPill } from './ai-status-pill';
import { ShellNav } from './shell-nav';

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const storedActiveId = useActiveWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useFocusMainHeadingOnRouteChange(location.pathname);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.key.toLowerCase() !== 'k') return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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
    <div className="relative min-h-dvh bg-surface text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[70] focus:rounded-full focus:border focus:border-line focus:bg-raised focus:px-4 focus:py-2 focus:type-body focus:font-semibold focus:shadow-[var(--shadow-overlay)]"
      >
        {LABEL.skipToContent}
      </a>

      <aside className="app-sidebar fixed inset-y-0 left-0 z-20 hidden h-dvh w-[272px] xl:flex xl:flex-col">
        <ShellNav
          currentWorkspaceId={currentWorkspaceId}
          onNavigate={() => setDrawerOpen(false)}
          onSwitchWorkspace={switchWorkspace}
          onOpenSearch={() => setSearchOpen(true)}
        />
      </aside>

      <div className="app-shell-content relative z-10 flex min-h-dvh min-w-0 flex-col xl:pl-[272px]">
        <header className="app-topbar fixed inset-x-0 top-0 z-30 flex min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] items-center gap-1.5 px-2.5 pb-1 pt-[env(safe-area-inset-top,0px)] xl:hidden">
          <IconButton label={ARIA.navMenu} onClick={() => setDrawerOpen(true)}>
            <Menu size={21} strokeWidth={2} aria-hidden="true" />
          </IconButton>
          <span className="type-body min-w-0 flex-1 truncate font-semibold">{topBarName}</span>
          <IconButton label={copy('search.action')} onClick={() => setSearchOpen(true)}>
            <Search size={19} strokeWidth={2} aria-hidden="true" />
          </IconButton>
          <AiStatusPill />
          <FullscreenToggle />
          <ThemeToggle />
        </header>

        <main
          id="main"
          className="min-w-0 flex-1 pt-[calc(3.5rem+env(safe-area-inset-top,0px))] xl:pt-0"
        >
          <div className="mx-auto w-full max-w-[1040px] px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] md:px-8 md:py-9 xl:px-10 xl:py-10">
            <Outlet />
          </div>
        </main>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={LABEL.navigation}
        side="left"
        closeLabel={ARIA.overlayClose}
        className="max-w-[320px]"
      >
        <ShellNav
          currentWorkspaceId={currentWorkspaceId}
          onNavigate={() => setDrawerOpen(false)}
          onSwitchWorkspace={switchWorkspace}
          onOpenSearch={() => setSearchOpen(true)}
        />
      </SideDrawer>

      <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} workspaceId={currentWorkspaceId ?? null} />
    </div>
  );
}

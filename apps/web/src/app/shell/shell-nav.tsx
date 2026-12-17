import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Files,
  FolderKanban,
  LayoutDashboard,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { copy, LABEL } from '../../shared/copy/copy';
import { BrandMark } from '../../shared/ui/brand-mark';
import { Button } from '../../shared/ui/button';
import { SelectField } from '../../shared/ui/field';
import { ThemeToggle } from '../../shared/ui/theme-toggle';
import { FullscreenToggle } from '../../shared/ui/fullscreen-toggle';
import { useWorkspaces } from '../../features/workspaces/hooks/useWorkspaces';
import { useActiveWorkspaceId, setActiveWorkspaceId } from '../../features/workspaces/hooks/useActiveWorkspace';
import { AiStatusPill } from './ai-status-pill';

interface ShellNavProps {
  currentWorkspaceId: string | null;
  onNavigate: () => void;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenSearch: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export function ShellNav({ currentWorkspaceId, onNavigate, onSwitchWorkspace, onOpenSearch }: ShellNavProps) {
  const workspacesQuery = useWorkspaces();
  const storedActiveId = useActiveWorkspaceId();
  const workspaces = workspacesQuery.data?.workspaces ?? [];
  const selectValue = currentWorkspaceId ?? storedActiveId ?? '';

  const navItems: NavItem[] = [{ to: '/', label: copy('shell.nav.workspaces'), icon: FolderKanban, end: true }];
  if (currentWorkspaceId) {
    const base = `/w/${currentWorkspaceId}`;
    navItems.push(
      { to: `${base}/today`, label: copy('shell.nav.today'), icon: LayoutDashboard },
      { to: `${base}/lessons`, label: copy('shell.nav.lessons'), icon: BookOpen },
      { to: `${base}/progress`, label: copy('shell.nav.progress'), icon: BarChart3 },
      { to: `${base}/files`, label: copy('shell.nav.files'), icon: Files },
    );
  }
  navItems.push({ to: '/settings', label: copy('shell.nav.settings'), icon: Settings });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-col gap-4 px-4 pb-4 pt-5">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-3 self-start rounded-[12px] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <BrandMark size={32} />
          <span className="flex min-w-0 flex-col">
            <span className="text-[22px] font-bold leading-none tracking-[-0.03em] text-ink">Beez</span>
            <span className="type-label mt-1 text-muted">{copy('shell.brand.tagline')}</span>
          </span>
        </Link>

        {workspaces.length > 0 ? (
          <div className="rounded-[14px] border border-line bg-raised/70 p-3 shadow-[var(--highlight)]">
            <SelectField
              label={LABEL.activeWorkspace}
              value={workspaces.some((workspace) => workspace.id === selectValue) ? selectValue : null}
              placeholder={LABEL.activeWorkspace}
              entries={workspaces.map((workspace) => ({
                value: workspace.id,
                label: workspace.displayName,
              }))}
              onValueChange={(nextId) => {
                if (!nextId) return;
                setActiveWorkspaceId(nextId);
                onSwitchWorkspace(nextId);
                onNavigate();
              }}
            />
          </div>
        ) : null}

        <Button
          variant="secondary"
          className="min-h-10 w-full justify-start px-3 py-2 text-[13px]"
          onClick={() => {
            onNavigate();
            onOpenSearch();
          }}
        >
          <Search size={16} strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">{copy('search.action')}</span>
          <kbd className="type-mono rounded-[6px] bg-raised px-1.5 py-0.5 text-muted">⌘K</kbd>
        </Button>
      </div>

      <nav aria-label={LABEL.navigation} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'nav-link relative flex min-h-11 items-center gap-3 rounded-[11px] px-3 type-body transition-colors duration-150 ease-[var(--ease-out)]',
                      isActive
                        ? 'bg-accent-soft font-semibold text-ink'
                        : 'text-muted hover:bg-fill hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        size={19}
                        strokeWidth={isActive ? 2.15 : 1.9}
                        aria-hidden="true"
                        className={cn('shrink-0 transition-colors', isActive ? 'text-ink' : 'text-muted group-hover:text-ink')}
                      />
                      <span className="min-w-0 break-words">{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-4" aria-live="polite">
        <div className="min-w-0 flex-1">
          <AiStatusPill />
        </div>
        <FullscreenToggle />
        <ThemeToggle />
      </div>
    </div>
  );
}

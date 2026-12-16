import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Files,
  FolderKanban,
  LayoutDashboard,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { copy, LABEL } from '../../shared/copy/copy';
import { BrandMark } from '../../shared/ui/brand-mark';
import { SelectField } from '../../shared/ui/field';
import { ThemeToggle } from '../../shared/ui/theme-toggle';
import { useWorkspaces } from '../../features/workspaces/hooks/useWorkspaces';
import { useActiveWorkspaceId, setActiveWorkspaceId } from '../../features/workspaces/hooks/useActiveWorkspace';
import { AiStatusPill } from './ai-status-pill';

interface ShellNavProps {
  currentWorkspaceId: string | null;
  onNavigate: () => void;
  onSwitchWorkspace: (workspaceId: string) => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export function ShellNav({ currentWorkspaceId, onNavigate, onSwitchWorkspace }: ShellNavProps) {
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
          className="group flex items-center gap-3 self-start rounded-[var(--radius-sm)] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <BrandMark size={38} className="transition-transform duration-200 ease-[var(--ease-out)] group-hover:scale-[1.04]" />
          <span className="flex min-w-0 flex-col">
            <span className="font-display text-[27px] font-semibold leading-none tracking-[-0.035em] text-ink">Beez</span>
            <span className="type-eyebrow mt-1 text-[9.5px] tracking-[0.19em]">{copy('shell.brand.tagline')}</span>
          </span>
        </Link>

        {workspaces.length > 0 ? (
          <div className="rounded-[var(--radius-md)] border border-line bg-raised/70 p-3 shadow-[inset_0_1px_0_0_var(--highlight)]">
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
      </div>

      <nav aria-label={LABEL.navigation} className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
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
                      'nav-link group relative flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 type-body transition-colors duration-150 ease-[var(--ease-out)]',
                      isActive
                        ? 'bg-accent-soft font-semibold text-accent shadow-[inset_0_1px_0_0_var(--highlight)]'
                        : 'text-muted hover:bg-raised hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        size={18}
                        strokeWidth={1.75}
                        aria-hidden="true"
                        className={cn('shrink-0 transition-colors', isActive ? 'text-accent' : 'text-muted group-hover:text-ink')}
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
        <ThemeToggle />
      </div>
    </div>
  );
}

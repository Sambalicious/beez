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
import clsx from 'clsx';
import { copy, LABEL } from '../../shared/copy/copy';
import { SelectField } from '../../shared/ui/field';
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
      <div className="flex shrink-0 flex-col gap-3 px-4 py-4">
        <Link to="/" onClick={onNavigate} className="type-h1 self-start">
          Beez
        </Link>
        {workspaces.length > 0 ? (
          <SelectField
            label={LABEL.activeWorkspace}
            value={selectValue}
            onChange={(event) => {
              const nextId = event.target.value;
              if (!nextId) return;
              setActiveWorkspaceId(nextId);
              onSwitchWorkspace(nextId);
              onNavigate();
            }}
          >
            {!workspaces.some((workspace) => workspace.id === selectValue) ? (
              <option value="">{LABEL.activeWorkspace}</option>
            ) : null}
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.displayName}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>

      <nav aria-label={LABEL.navigation} className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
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
                    clsx(
                      'flex items-center gap-2 rounded-sm px-2 py-2 type-body transition-colors',
                      isActive
                        ? 'bg-accent-soft font-medium text-accent'
                        : 'text-ink hover:bg-raised',
                    )
                  }
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 break-words">{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex shrink-0 items-center border-t border-line px-4 py-3" aria-live="polite">
        <AiStatusPill />
      </div>
    </div>
  );
}

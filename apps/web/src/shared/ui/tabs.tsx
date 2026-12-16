import type { ComponentProps } from 'react';
import * as TabsPrimitive from '@ui-sdk/react/tabs';
import { cn } from 'cn';

function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Tabs>) {
  return <TabsPrimitive.Tabs className={cn('flex flex-col gap-4', className)} {...props} />;
}

function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsList>) {
  return (
    <TabsPrimitive.TabsList
      className={cn('inline-flex w-fit items-center gap-1 border-b border-line text-muted', className)}
      {...props}
    />
  );
}

function TabsTab({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsTab>) {
  return (
    <TabsPrimitive.TabsTab
      className={cn(
        'relative inline-flex items-center justify-center px-3 py-2 type-body font-medium text-muted outline-none transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-55 data-[selected]:text-ink data-[selected]:after:absolute data-[selected]:after:inset-x-0 data-[selected]:after:-bottom-px data-[selected]:after:h-0.5 data-[selected]:after:bg-accent',
        className,
      )}
      {...props}
    />
  );
}

function TabsPanel({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsPanel>) {
  return <TabsPrimitive.TabsPanel className={cn('outline-none', className)} {...props} />;
}

export { Tabs, TabsList, TabsTab, TabsPanel };

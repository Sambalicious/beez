import type { ComponentProps } from 'react';
import * as TabsPrimitive from '@ui-sdk/react/tabs';
import { cn } from 'cn';

function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Tabs>) {
  return <TabsPrimitive.Tabs className={cn('flex flex-col gap-5', className)} {...props} />;
}

function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsList>) {
  return <TabsPrimitive.TabsList className={cn('segmented-control max-w-full overflow-x-auto', className)} {...props} />;
}

function TabsTab({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsTab>) {
  return <TabsPrimitive.TabsTab className={cn('segmented-tab whitespace-nowrap disabled:pointer-events-none disabled:opacity-55', className)} {...props} />;
}

function TabsPanel({ className, ...props }: ComponentProps<typeof TabsPrimitive.TabsPanel>) {
  return <TabsPrimitive.TabsPanel className={cn('outline-none', className)} {...props} />;
}

export { Tabs, TabsList, TabsTab, TabsPanel };

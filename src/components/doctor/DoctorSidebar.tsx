/* Solid Dark Navy (#102A43) Clinical Sidebar delegating to shared PortalSidebar */
import React from 'react';
import {
  ClipboardList,
  FileText,
  FolderArchive,
  LayoutGrid,
  UserPlus
} from 'lucide-react';
import { PortalSidebar, type PortalSidebarItem } from '../common/PortalSidebar';
import type { DoctorPortalView } from '../../types';

export type { DoctorPortalView };

interface DoctorSidebarProps {
  activeView: DoctorPortalView;
  onSelectView: (view: DoctorPortalView) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  queueCount: number;
  reportsCount: number;
  unreadReportsCount?: number;
  recordsCount: number;
  onSignOut: () => void;
}

export const DoctorSidebar: React.FC<DoctorSidebarProps> = ({
  activeView,
  onSelectView,
  isExpanded,
  onToggleExpand,
  queueCount,
  reportsCount,
  unreadReportsCount = 0,
  recordsCount,
  onSignOut
}) => {
  const navItems: PortalSidebarItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      Icon: LayoutGrid,
      showCollapsedBadge: false
    },
    {
      id: 'walkin',
      label: 'Walk-in Desk',
      Icon: UserPlus,
      showCollapsedBadge: false
    },
    {
      id: 'queue',
      label: 'OPD Queue',
      Icon: ClipboardList,
      count: queueCount,
      showCollapsedBadge: true
    },
    {
      id: 'reports',
      label: 'Patient Reports',
      Icon: FileText,
      count: unreadReportsCount > 0 ? unreadReportsCount : reportsCount,
      highlightNew: unreadReportsCount > 0,
      showCollapsedBadge: unreadReportsCount > 0
    },
    {
      id: 'records',
      label: 'Past Records',
      Icon: FolderArchive,
      count: recordsCount,
      showCollapsedBadge: false
    }
  ];

  return (
    <PortalSidebar
      title="Workstation"
      items={navItems}
      activeId={activeView}
      onSelect={id => onSelectView(id as DoctorPortalView)}
      isExpanded={isExpanded}
      onToggleExpand={onToggleExpand}
      onSignOut={onSignOut}
      unreadBadgeCount={unreadReportsCount}
      mobileDrawerLabel="Doctor workstation navigation"
      desktopAriaLabel="Doctor workstation sidebar"
      navAriaLabel="Doctor sections"
    />
  );
};

import React from 'react';
import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import { NavItem } from '@/types';

interface CustomIcon {
  src: string;
  style?: React.CSSProperties;
}

export interface SidebarItemProps {
  item: NavItem;
  /** Icon-rail mode: hides the label and badge, keeps the icon with a tooltip. */
  collapsed?: boolean;
  onNavigate?: () => void;
}

export const SidebarItem: React.FC<SidebarItemProps> = ({ item, collapsed = false, onNavigate }) => {
  const isCustomIcon = (icon: string | CustomIcon): icon is CustomIcon =>
    typeof icon === 'object' && icon !== null && 'src' in icon;

  return (
    <NavLink
      to={item.path}
      end={item.exact}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      onClick={onNavigate}
      className={({ isActive }) =>
        clsx(
          'flex items-center rounded-xl text-label-md transition-all duration-150 select-none group border',
          collapsed ? 'justify-center px-0 py-unit-sm w-10 h-10' : 'justify-between px-unit-md py-2',
          isActive
            ? 'bg-gradient-to-r from-[#65DCD5]/22 to-[#43637E]/30 text-[#D9FFF4] font-semibold border-[#65DCD5]/40 shadow-[0_4px_14px_rgba(101,220,213,0.14)]'
            : 'text-[#D9FFF4]/75 hover:bg-white/[0.07] hover:text-white hover:border-[#65DCD5]/20 border-transparent'
        )
      }
    >
      {({ isActive }) => (
        <>
          <div className={`flex items-center min-w-0 ${collapsed ? '' : 'gap-unit-md'}`}>
            {isCustomIcon(item.icon) ? (
              <img
                src={item.icon.src}
                alt={item.label}
                className="w-5 h-5 shrink-0 group-hover:scale-105 transition-transform"
                style={item.icon.style}
              />
            ) : (
              <span
                className={clsx(
                  'material-symbols-outlined text-[20px] shrink-0 leading-none group-hover:scale-105 transition-transform',
                  isActive ? 'text-[#65DCD5]' : 'text-[#D9FFF4]/70 group-hover:text-[#65DCD5]'
                )}
              >
                {item.icon}
              </span>
            )}
            {!collapsed && <span className="truncate font-sans text-label-md">{item.label}</span>}
          </div>

          {!collapsed && item.badge !== undefined && (
            <span
              className={clsx(
                'px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold transition-colors',
                isActive
                  ? 'bg-[#65DCD5] text-[#321E48]'
                  : 'bg-[#65DCD5]/15 text-[#65DCD5] border border-[#65DCD5]/25'
              )}
            >
              {item.badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
};

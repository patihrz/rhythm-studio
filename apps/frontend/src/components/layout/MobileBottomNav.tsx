import { NavLink, useLocation } from 'react-router-dom';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function MobileBottomNav() {
  const t = useT();
  const location = useLocation();
  const items = [
    { to: '/', label: t.nav.dashboard },
    { to: '/orders', label: t.nav.orders },
    { to: '/worker', label: t.nav.worker },
    { to: '/logs', label: t.nav.logs },
    { to: '/settings', label: t.nav.settings },
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      aria-label={t.nav.mobileNav}
    >
      <div className="grid grid-cols-5 gap-1">
        {items.map(({ to, label }) => {
          const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'min-h-[48px] rounded-[12px] px-1 text-[11px] font-medium flex items-center justify-center text-center',
                active ? 'bg-forest text-forest-ink' : 'text-ink'
              )}
            >
              {label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

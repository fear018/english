import { NavLink, Outlet } from 'react-router';
import { useHealth } from '../api/health';

const NAV_ITEMS = [
  { to: '/', label: 'Today', end: true },
  { to: '/practice', label: 'Practice', end: false },
  { to: '/stories', label: 'Stories', end: false },
  { to: '/vlog', label: 'Vlog', end: false },
  { to: '/review', label: 'Review', end: false },
  { to: '/progress', label: 'Progress', end: false },
  { to: '/knowledge', label: 'Grammar & Words', end: false },
  { to: '/settings', label: 'Settings', end: false },
] as const;

function ServerStatus() {
  const health = useHealth();
  let color = 'bg-slate-300';
  let label = 'Checking server…';
  if (health.isError) {
    color = 'bg-red-500';
    label = 'Server offline';
  } else if (health.data?.db === 'down') {
    color = 'bg-amber-500';
    label = 'Database offline';
  } else if (health.data) {
    color = 'bg-emerald-500';
    label = 'Connected';
  }
  return (
    <div className="flex items-center gap-2 text-xs text-slate-500">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </div>
  );
}

export function Layout() {
  return (
    <div className="flex h-full min-w-[1024px]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6">
        <div className="mb-8 px-2">
          <div className="text-lg font-semibold tracking-tight">Speaking Trainer</div>
          <div className="text-xs text-slate-500">B1 → B2</div>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-2">
          <ServerStatus />
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-10 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

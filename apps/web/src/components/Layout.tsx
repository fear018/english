import { NavLink, Outlet } from 'react-router';

const NAV_ITEMS = [
  { to: '/stories', label: 'Stories', end: false },
  { to: '/storytelling', label: 'Storytelling', end: false },
  { to: '/it-stories', label: 'IT Stories', end: false },
  { to: '/words', label: 'Words', end: false },
  { to: '/verbs', label: 'Verbs', end: false },
  { to: '/grammar', label: 'Grammar', end: false },
] as const;

export function Layout() {
  return (
    <div className="flex h-full min-w-[1024px]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6">
        <div className="mb-8 px-2">
          <div className="text-lg font-semibold tracking-tight">English Stories</div>
          <div className="text-xs text-slate-500">Read, tap a word, retell</div>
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
        <div className="px-2 text-xs text-slate-400">Read marks are saved in this browser.</div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-10 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

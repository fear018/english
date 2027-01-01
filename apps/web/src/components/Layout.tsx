import type { PolishLevel } from '@engt/shared';
import { NavLink, Outlet } from 'react-router';

const polishGroup = (level: PolishLevel, title: string) => ({
  title,
  items: [
    { to: `/polish/${level}/plan`, label: 'План' },
    { to: `/polish/${level}/reading`, label: 'Чтение' },
    { to: `/polish/${level}/words`, label: 'Слова' },
    { to: `/polish/${level}/phrases`, label: 'Фразы' },
    { to: `/polish/${level}/dialogues`, label: 'Диалоги' },
    { to: `/polish/${level}/grammar`, label: 'Грамматика' },
  ],
});

const NAV_GROUPS = [
  {
    title: 'English',
    items: [
      { to: '/storytelling', label: 'Storytelling' },
      { to: '/grammar', label: 'Grammar' },
      { to: '/collocations', label: 'Collocations' },
      { to: '/verbs', label: 'Verbs' },
      { to: '/stories', label: 'Stories' },
    ],
  },
  polishGroup('a0', 'Польский A0'),
  polishGroup('a1', 'Польский A1'),
];

export function Layout() {
  return (
    <div className="flex h-full min-w-[1024px]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6">
        <div className="mb-8 px-2">
          <div className="text-lg font-semibold tracking-tight">English Stories</div>
          <div className="text-xs text-slate-500">Read, tap a word, retell</div>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="mb-3 flex flex-col gap-0.5">
              <div className="px-3 text-xs font-semibold text-slate-400">{group.title}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-1 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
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

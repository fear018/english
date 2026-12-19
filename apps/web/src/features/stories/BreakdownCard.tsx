import type { StoryBreakdown, StoryPartRole } from '@engt/shared';
import { Card } from '../../components/ui';

const ROLE_LABEL: Record<StoryPartRole, string> = {
  hook: 'Завязка',
  problem: 'Проблема',
  turn: 'Поворот',
  takeaway: 'Вывод',
  ending: 'Финал',
};

/** How the story is built, part by part, with its phrases as templates for your own story. */
export function BreakdownCard({ breakdown }: { breakdown: StoryBreakdown }) {
  return (
    <Card className="mt-6">
      <h2 className="font-semibold">How this story is built</h2>
      <p className="mt-1 text-sm text-slate-500">
        Use the phrases on the right to tell your own story in the same order.
      </p>
      <ol className="mt-4 space-y-5">
        {breakdown.parts.map((part, index) => (
          <li key={index} className="border-t border-slate-100 pt-4">
            <h3 className="font-medium text-indigo-700">
              {index + 1}. {ROLE_LABEL[part.role]}
            </h3>
            <p className="mt-1 text-sm text-slate-600">{part.what}</p>
            <ul className="mt-3 space-y-2">
              {part.phrases.map((phrase) => (
                <li key={phrase.text} className="grid grid-cols-2 gap-4">
                  <div>
                    <div>{phrase.text}</div>
                    <div className="text-sm text-slate-500">{phrase.ru}</div>
                  </div>
                  <div className="rounded-lg bg-indigo-50 px-3 py-2 font-medium text-slate-800">
                    {phrase.template}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Card>
  );
}

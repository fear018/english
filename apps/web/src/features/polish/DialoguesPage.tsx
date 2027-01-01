import type { PolishLevel } from '@engt/shared';
import { Button, Card } from '../../components/ui';
import { Line, PolishPage } from './PolishPage';
import { speak } from './speech';

/** Short everyday dialogues, each can be played as a whole. */
export function PolishDialoguesPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage
      level={level}
      title="Диалоги"
      subtitle="Сначала послушай весь диалог, потом прочитай его вслух за обоих."
    >
      {(course) =>
        course.dialogues.map((dialogue) => (
          <div key={dialogue.id} id={dialogue.id} className="mb-6 scroll-mt-4">
            <Card>
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">{dialogue.title}</h2>
                  <p className="text-sm text-slate-500">{dialogue.situation}</p>
                </div>
                <Button
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => speak(dialogue.lines.map(({ line }) => line.pl))}
                >
                  🔊 Весь диалог
                </Button>
              </div>
              <ul className="space-y-2">
                {dialogue.lines.map(({ who, line }, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="w-28 shrink-0 text-sm leading-6 text-slate-400">{who}</span>
                    <Line line={line} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ))
      }
    </PolishPage>
  );
}

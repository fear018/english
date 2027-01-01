import type { PolishCourse, PolishLevel, PolishLine } from '@engt/shared';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { usePolish } from '../../api/library';
import { Rich } from '../../components/Rich';
import { Button, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { speak, stopSpeaking, useVoiceStatus } from './speech';

const HINTS_KEY = 'polish.hints';
const HintsContext = createContext(true);

/** Scrolls to the part named in the link (#family), once the course is on the page. */
function ScrollToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return null;
}

function VoiceNotice() {
  const status = useVoiceStatus();
  if (status === 'ready' || status === 'loading') return null;
  return (
    <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      {status === 'missing'
        ? 'В этом браузере нет польского голоса, поэтому 🔊 может читать неправильно. На Mac: Системные настройки → Универсальный доступ → Устный контент → Системный голос → Управление голосами → Польский. Потом перезапусти браузер.'
        : 'Этот браузер не умеет читать вслух. Открой сайт в Chrome, Safari или Edge.'}
    </div>
  );
}

/** A page of the Polish course: header, the switch for the reading hints and the loaded course. */
export function PolishPage({
  level,
  title,
  subtitle,
  children,
}: {
  level: PolishLevel;
  title: string;
  subtitle: string;
  children: (course: PolishCourse) => ReactNode;
}) {
  const polish = usePolish(level);
  const [hints, setHints] = useState(() => localStorage.getItem(HINTS_KEY) !== 'off');
  useEffect(() => stopSpeaking, []);
  const toggle = () => {
    localStorage.setItem(HINTS_KEY, hints ? 'off' : 'on');
    setHints(!hints);
  };
  return (
    <HintsContext.Provider value={hints}>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Button variant="secondary" className="shrink-0" aria-pressed={hints} onClick={toggle}>
            {hints ? 'Скрыть русские подсказки' : 'Показать русские подсказки'}
          </Button>
        }
      />
      <VoiceNotice />
      {polish.isLoading ? <Spinner /> : null}
      {polish.error ? <ErrorMessage error={polish.error} /> : null}
      {polish.data ? (
        <>
          {children(polish.data)}
          <ScrollToHash />
        </>
      ) : null}
    </HintsContext.Provider>
  );
}

/** A Polish line with its voice button, reading hint and translation. */
export function Line({ line }: { line: PolishLine }) {
  const hints = useContext(HintsContext);
  return (
    <div className="flex items-start gap-2">
      <button
        type="button"
        onClick={() => speak([line.pl])}
        aria-label={`Послушать: ${line.pl.replaceAll('**', '')}`}
        className="shrink-0 rounded px-1 hover:bg-indigo-50"
      >
        🔊
      </button>
      <div>
        <span lang="pl" className="font-medium">
          <Rich text={line.pl} />
        </span>
        {hints ? <span className="ml-2 text-sm text-indigo-600">[{line.read}]</span> : null}
        <span className="text-slate-500"> — {line.ru}</span>
      </div>
    </div>
  );
}

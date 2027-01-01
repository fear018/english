import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { CollocationsPage } from './features/collocations/CollocationsPage';
import { GrammarPage } from './features/grammar/GrammarPage';
import { PolishDialoguesPage } from './features/polish/DialoguesPage';
import { PolishPhrasesPage, PolishWordsPage } from './features/polish/GroupsPage';
import { PolishPlanPage } from './features/polish/PlanPage';
import { PolishGrammarPage, PolishReadingPage } from './features/polish/TopicsPage';
import { StoriesPage } from './features/stories/StoriesPage';
import { StoryReaderPage } from './features/stories/StoryReaderPage';
import { VerbsPage } from './features/verbs/VerbsPage';
import { POLISH_LEVEL_PAGES } from './static-pages';
import { NotFoundPage } from './pages/placeholders';

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <Navigate to="/storytelling" replace /> },
        { path: 'stories', element: <StoriesPage key="everyday" collection="everyday" /> },
        { path: 'stories/:storyId', element: <StoryReaderPage /> },
        {
          path: 'storytelling',
          element: <StoriesPage key="storytelling" collection="storytelling" />,
        },
        { path: 'storytelling/:storyId', element: <StoryReaderPage /> },
        // Old links: the IT stories are part of Stories now.
        { path: 'it-stories', element: <Navigate to="/stories" replace /> },
        { path: 'it-stories/:storyId', element: <StoryReaderPage /> },
        { path: 'verbs', element: <VerbsPage /> },
        { path: 'grammar', element: <GrammarPage /> },
        { path: 'collocations', element: <CollocationsPage /> },
        ...POLISH_LEVEL_PAGES.flatMap((level) => [
          { path: `polish/${level}/plan`, element: <PolishPlanPage level={level} /> },
          { path: `polish/${level}/reading`, element: <PolishReadingPage level={level} /> },
          { path: `polish/${level}/words`, element: <PolishWordsPage level={level} /> },
          { path: `polish/${level}/phrases`, element: <PolishPhrasesPage level={level} /> },
          { path: `polish/${level}/dialogues`, element: <PolishDialoguesPage level={level} /> },
          { path: `polish/${level}/grammar`, element: <PolishGrammarPage level={level} /> },
        ]),
        { path: 'polish/*', element: <Navigate to="/polish/a0/plan" replace /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
);

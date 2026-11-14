import { APP_NAME } from '@engt/shared';
import { pageTitle } from './pageTitle';

export function App() {
  return <h1>{pageTitle(APP_NAME)}</h1>;
}

import { Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceSkeleton } from './components/WorkspaceSkeleton';
import { lazyWithRetry } from './utils/lazyWithRetry';

const CrmWorkspace = lazyWithRetry(() =>
  import('./components/CrmWorkspace').then((m) => ({ default: m.CrmWorkspace }))
);

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<WorkspaceSkeleton />}>
        <CrmWorkspace />
      </Suspense>
    </ErrorBoundary>
  );
}

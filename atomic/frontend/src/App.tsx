import { Component, createSignal } from 'solid-js';
import DiffInput from './components/DiffInput';
import DiffViewer from './components/DiffViewer';
import RepoSelector from './components/RepoSelector';
import { parseUnifiedDiff, type ParsedDiff } from './utils/diffParser';
// @ts-ignore - Wails generated file
import { GetWorktreeDiff } from '../wailsjs/go/main/App';

const App: Component = () => {
  const [parsedDiff, setParsedDiff] = createSignal<ParsedDiff | null>(null);
  const [parseError, setParseError] = createSignal<string | null>(null);
  const [repoPath, setRepoPath] = createSignal<string>('');
  const [isLoading, setIsLoading] = createSignal<boolean>(false);

  const handleParse = (diffText: string) => {
    if (!diffText.trim()) {
      setParsedDiff(null);
      setParseError(null);
      return;
    }

    try {
      const parsed = parseUnifiedDiff(diffText);
      setParsedDiff(parsed);
      setParseError(null);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : 'Failed to parse diff');
      setParsedDiff(null);
    }
  };

  const handleLoadGitDiff = async () => {
    const path = repoPath();
    if (!path.trim()) {
      setParseError('Please enter a repository path');
      return;
    }

    setIsLoading(true);
    setParseError(null);
    setParsedDiff(null);

    try {
      const diffText = await GetWorktreeDiff(path);
      if (diffText && diffText.trim()) {
        try {
          const parsed = parseUnifiedDiff(diffText);
          setParsedDiff(parsed);
          setParseError(null);
        } catch (parseErr) {
          setParseError(`Failed to parse diff: ${parseErr instanceof Error ? parseErr.message : 'Unknown parse error'}`);
          setParsedDiff(null);
        }
      } else {
        setParseError('No changes found between worktree and HEAD');
        setParsedDiff(null);
      }
    } catch (error) {
      // Extract error message - Go errors come as strings or Error objects
      let errorMessage = 'Failed to load git diff';
      if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error && typeof error === 'object') {
        // Try to extract message from error object
        if ('message' in error) {
          errorMessage = String(error.message);
        } else if ('error' in error) {
          errorMessage = String(error.error);
        } else {
          errorMessage = JSON.stringify(error);
        }
      }
      setParseError(errorMessage);
      setParsedDiff(null);
      console.error('Git diff error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div class="h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      <header class="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
        <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Unified Diff Viewer
        </h1>
      </header>
      
      <div class="flex-1 flex flex-col overflow-hidden">
        <RepoSelector 
          onSelect={setRepoPath}
          onLoadDiff={handleLoadGitDiff}
          isLoading={isLoading()}
        />
        
        <DiffInput onParse={handleParse} />
        
        {parseError() && (
          <div class="mx-4 mb-4 p-4 bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700 rounded-md">
            <p class="text-red-800 dark:text-red-200">
              <strong>Error:</strong> {parseError()}
            </p>
          </div>
        )}
        
        <DiffViewer diff={parsedDiff()} />
      </div>
    </div>
  );
};

export default App;

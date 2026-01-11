import { Component, createSignal } from 'solid-js';

interface RepoSelectorProps {
  onSelect: (repoPath: string) => void;
  onLoadDiff: () => void;
  isLoading?: boolean;
}

const RepoSelector: Component<RepoSelectorProps> = (props) => {
  const [repoPath, setRepoPath] = createSignal('');

  const handleLoad = () => {
    const path = repoPath().trim();
    if (path) {
      props.onSelect(path);
      props.onLoadDiff();
    }
  };

  return (
    <div class="p-4 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
      <div class="flex items-center gap-4">
        <label class="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
          Repository Path:
        </label>
        <input
          type="text"
          value={repoPath()}
          onInput={(e) => setRepoPath(e.currentTarget.value)}
          placeholder="/path/to/repo"
          class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handleLoad();
            }
          }}
        />
        <button
          onClick={handleLoad}
          disabled={props.isLoading || !repoPath().trim()}
          class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {props.isLoading ? 'Loading...' : 'Load Diff'}
        </button>
      </div>
    </div>
  );
};

export default RepoSelector;


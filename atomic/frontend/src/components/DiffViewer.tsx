import { Component, For } from 'solid-js';
import type { ParsedDiff, DiffFile, DiffHunk, DiffLine } from '../utils/diffParser';

interface DiffViewerProps {
  diff: ParsedDiff | null;
}

const DiffViewer: Component<DiffViewerProps> = (props) => {
  const getLineClass = (line: DiffLine): string => {
    const baseClass = 'px-2 py-1 font-mono text-sm';
    switch (line.type) {
      case 'added':
        return `${baseClass} bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200`;
      case 'removed':
        return `${baseClass} bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200`;
      case 'context':
        return `${baseClass} bg-gray-50 dark:bg-gray-800/50 text-gray-700 dark:text-gray-300`;
      default:
        return baseClass;
    }
  };

  const getLinePrefix = (line: DiffLine): string => {
    switch (line.type) {
      case 'added':
        return '+';
      case 'removed':
        return '-';
      case 'context':
        return ' ';
      default:
        return '';
    }
  };

  return (
    <div class="flex-1 overflow-auto p-4">
      {!props.diff || props.diff.files.length === 0 ? (
        <div class="flex items-center justify-center h-full text-gray-500 dark:text-gray-400">
          <p>No diff to display. Paste a unified diff and click "Parse Diff".</p>
        </div>
      ) : (
        <div class="space-y-8">
          <For each={props.diff.files}>
            {(file: DiffFile) => (
              <div class="border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden">
                {/* File header */}
                <div class="bg-gray-100 dark:bg-gray-800 px-4 py-2 border-b border-gray-300 dark:border-gray-700">
                  <div class="flex flex-col gap-1">
                    {file.oldPath && (
                      <div class="text-sm">
                        <span class="text-red-600 dark:text-red-400 font-semibold">---</span>{' '}
                        <span class="font-mono">{file.oldPath}</span>
                      </div>
                    )}
                    {file.newPath && (
                      <div class="text-sm">
                        <span class="text-green-600 dark:text-green-400 font-semibold">+++</span>{' '}
                        <span class="font-mono">{file.newPath}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Hunks */}
                <div class="bg-white dark:bg-gray-900">
                  <For each={file.hunks}>
                    {(hunk: DiffHunk) => (
                      <div class="border-b border-gray-200 dark:border-gray-700 last:border-b-0">
                        {/* Hunk header */}
                        <div class="bg-blue-50 dark:bg-blue-900/20 px-4 py-1 border-b border-gray-200 dark:border-gray-700">
                          <code class="text-xs text-blue-700 dark:text-blue-300 font-mono">
                            @@ -{hunk.oldStart},{hunk.oldCount} +{hunk.newStart},{hunk.newCount} @@
                          </code>
                        </div>

                        {/* Hunk lines */}
                        <div class="overflow-x-auto">
                          <table class="w-full border-collapse">
                            <tbody>
                              <For each={hunk.lines}>
                                {(line: DiffLine) => (
                                  <tr>
                                    <td class="w-16 text-right px-2 py-1 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 border-r border-gray-200 dark:border-gray-700 select-none">
                                      {line.oldLineNumber ?? ''}
                                    </td>
                                    <td class="w-16 text-right px-2 py-1 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 border-r border-gray-200 dark:border-gray-700 select-none">
                                      {line.newLineNumber ?? ''}
                                    </td>
                                    <td class="w-6 text-center px-1 py-1 text-xs font-bold text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 select-none">
                                      {getLinePrefix(line)}
                                    </td>
                                    <td class={getLineClass(line)}>
                                      <pre class="inline whitespace-pre-wrap break-words">{line.content || ' '}</pre>
                                    </td>
                                  </tr>
                                )}
                              </For>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </div>
      )}
    </div>
  );
};

export default DiffViewer;


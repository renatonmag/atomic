import { Component, createSignal } from 'solid-js';

interface DiffInputProps {
  onParse: (diffText: string) => void;
}

const DiffInput: Component<DiffInputProps> = (props) => {
  const [diffText, setDiffText] = createSignal('');

  const handleParse = () => {
    const text = diffText().trim();
    if (text) {
      props.onParse(text);
    }
  };

  const handleClear = () => {
    setDiffText('');
    props.onParse('');
  };

  return (
    <div class="flex flex-col gap-4 p-4">
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-semibold text-gray-800 dark:text-gray-200">
          Unified Diff Input
        </h2>
        <div class="flex gap-2">
          <button
            onClick={handleParse}
            class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            Parse Diff
          </button>
          <button
            onClick={handleClear}
            class="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors"
          >
            Clear
          </button>
        </div>
      </div>
      <textarea
        value={diffText()}
        onInput={(e) => setDiffText(e.currentTarget.value)}
        placeholder="Paste your unified diff here..."
        class="w-full h-48 p-3 border border-gray-300 dark:border-gray-600 rounded-md font-mono text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>
  );
};

export default DiffInput;


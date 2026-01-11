export interface DiffLine {
  type: 'added' | 'removed' | 'context' | 'header';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface DiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
}

export interface DiffFile {
  oldPath?: string;
  newPath?: string;
  oldMode?: string;
  newMode?: string;
  hunks: DiffHunk[];
}

export interface ParsedDiff {
  files: DiffFile[];
}

/**
 * Parses a unified diff string into a structured format
 */
export function parseUnifiedDiff(diffText: string): ParsedDiff {
  const lines = diffText.split('\n');
  const files: DiffFile[] = [];
  let currentFile: DiffFile | null = null;
  let currentHunk: DiffHunk | null = null;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // File header: --- a/path or +++ b/path
    if (line.startsWith('--- ')) {
      // Start a new file if we encounter a --- line
      if (currentFile && currentHunk) {
        currentFile.hunks.push(currentHunk);
        currentHunk = null;
      }
      if (currentFile) {
        files.push(currentFile);
      }
      
      currentFile = {
        oldPath: line.substring(4).trim(),
        hunks: [],
      };
      i++;
      continue;
    }

    if (line.startsWith('+++ ')) {
      if (currentFile) {
        currentFile.newPath = line.substring(4).trim();
      }
      i++;
      continue;
    }

    // Hunk header: @@ -oldStart,oldCount +newStart,newCount @@
    if (line.startsWith('@@')) {
      if (currentFile && currentHunk) {
        currentFile.hunks.push(currentHunk);
      }
      
      const hunkMatch = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (hunkMatch) {
        currentHunk = {
          oldStart: parseInt(hunkMatch[1], 10),
          oldCount: hunkMatch[2] ? parseInt(hunkMatch[2], 10) : 1,
          newStart: parseInt(hunkMatch[3], 10),
          newCount: hunkMatch[4] ? parseInt(hunkMatch[4], 10) : 1,
          lines: [],
        };
      }
      i++;
      continue;
    }

    // Diff lines
    if (currentHunk) {
      let type: DiffLine['type'] = 'context';
      let content = line;
      let oldLineNumber: number | undefined;
      let newLineNumber: number | undefined;

      if (line.startsWith('+') && !line.startsWith('+++')) {
        type = 'added';
        content = line.substring(1);
        newLineNumber = currentHunk.newStart + currentHunk.lines.filter(l => l.type === 'added' || l.type === 'context').length;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        type = 'removed';
        content = line.substring(1);
        oldLineNumber = currentHunk.oldStart + currentHunk.lines.filter(l => l.type === 'removed' || l.type === 'context').length;
      } else if (line.startsWith(' ')) {
        type = 'context';
        content = line.substring(1);
        oldLineNumber = currentHunk.oldStart + currentHunk.lines.filter(l => l.type === 'removed' || l.type === 'context').length;
        newLineNumber = currentHunk.newStart + currentHunk.lines.filter(l => l.type === 'added' || l.type === 'context').length;
      }

      currentHunk.lines.push({
        type,
        content,
        oldLineNumber,
        newLineNumber,
      });
    }

    i++;
  }

  // Push the last hunk and file
  if (currentFile && currentHunk) {
    currentFile.hunks.push(currentHunk);
  }
  if (currentFile) {
    files.push(currentFile);
  }

  return { files };
}


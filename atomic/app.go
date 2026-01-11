package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-git/go-git/v5"
	"github.com/go-git/go-git/v5/plumbing/object"
)

// App struct
type App struct {
	ctx context.Context
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

// GetWorktreeDiff returns the unified diff between the worktree and HEAD for the given repository path
func (a *App) GetWorktreeDiff(repoPath string) (string, error) {
	// Resolve the absolute path
	absPath, err := filepath.Abs(repoPath)
	if err != nil {
		return "", fmt.Errorf("invalid path: %w", err)
	}

	// Check if the path exists
	if _, err := os.Stat(absPath); os.IsNotExist(err) {
		return "", fmt.Errorf("path does not exist: %s", absPath)
	}

	// Open the repository
	repo, err := git.PlainOpen(absPath)
	if err != nil {
		return "", fmt.Errorf("failed to open repository: %w", err)
	}

	// Get the worktree
	worktree, err := repo.Worktree()
	if err != nil {
		return "", fmt.Errorf("failed to get worktree: %w", err)
	}

	// Get HEAD commit
	headRef, err := repo.Head()
	if err != nil {
		return "", fmt.Errorf("failed to get HEAD (repository may be empty or have no commits): %w", err)
	}

	// Check if the commit exists
	headHash := headRef.Hash()
	headCommit, err := repo.CommitObject(headHash)
	var headTree *object.Tree

	if err != nil {
		// HEAD commit doesn't exist - this can happen with corrupted repos
		// Try to create an empty tree to compare against
		headTree = nil
	} else {
		// Get the tree from HEAD
		headTree, err = headCommit.Tree()
		if err != nil {
			return "", fmt.Errorf("failed to get HEAD tree: %w", err)
		}
	}

	// Get the worktree status to find changed files
	status, err := worktree.Status()

	var diffOutput bytes.Buffer
	hasChanges := false

	if err != nil {
		// If status fails due to missing objects, fall back to manual file scanning
		// This handles corrupted repositories where objects are missing
		return getWorktreeDiffFallback(worktree, headTree, absPath)
	}

	// Iterate through status and generate patches for each changed file
	for filePath, fileStatus := range status {
		// Skip unmodified files
		if fileStatus.Worktree == git.Unmodified && fileStatus.Staging == git.Unmodified {
			continue
		}

		hasChanges = true

		// Get the file from HEAD tree (if it exists and HEAD tree is available)
		var headFile *object.File
		if headTree != nil {
			headFile, err = headTree.File(filePath)
			if err != nil && fileStatus.Worktree != git.Untracked {
				// File doesn't exist in HEAD, skip
				continue
			}
		}

		if fileStatus.Worktree != git.Deleted {
			// Read file from worktree filesystem and generate patch
			patch, err := generatePatchForFile(worktree, headTree, filePath, fileStatus, headFile)
			if err != nil {
				// Log error but continue with other files
				continue
			}
			if patch != "" {
				diffOutput.WriteString(patch)
				diffOutput.WriteString("\n")
			}
		} else {
			// File was deleted - generate deletion patch
			if headFile != nil {
				patch, err := generateDeletionPatch(headFile, filePath)
				if err == nil && patch != "" {
					diffOutput.WriteString(patch)
					diffOutput.WriteString("\n")
				}
			}
		}
	}

	// If no changes were found, return empty string (not an error)
	if !hasChanges {
		return "", nil
	}

	return diffOutput.String(), nil
}

// getWorktreeDiffFallback manually scans the worktree when Status() fails
func getWorktreeDiffFallback(worktree *git.Worktree, headTree *object.Tree, repoPath string) (string, error) {
	var diffOutput bytes.Buffer
	hasChanges := false
	worktreeFiles := make(map[string]bool)

	// Walk the worktree filesystem manually
	err := filepath.Walk(repoPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // Skip files we can't access
		}

		// Skip .git directory
		if info.IsDir() && (info.Name() == ".git" || strings.Contains(path, "/.git/")) {
			return filepath.SkipDir
		}

		// Skip directories
		if info.IsDir() {
			return nil
		}

		// Get relative path from repo root
		relPath, err := filepath.Rel(repoPath, path)
		if err != nil {
			return nil
		}

		// Normalize path separators for git
		relPath = filepath.ToSlash(relPath)
		worktreeFiles[relPath] = true

		// Get the file from HEAD tree (if it exists)
		var headFile *object.File
		if headTree != nil {
			headFile, _ = headTree.File(relPath)
		}

		// Read worktree file
		file, err := worktree.Filesystem.Open(relPath)
		if err != nil {
			return nil // Skip files we can't read
		}
		defer file.Close()

		content, err := io.ReadAll(file)
		if err != nil {
			return nil
		}

		worktreeContent := string(content)
		headContent := ""
		if headFile != nil {
			headContent, _ = headFile.Contents()
		}

		// Only generate diff if content differs or file is new
		if worktreeContent != headContent {
			hasChanges = true
			// Create a fake FileStatus for new/modified files
			fileStatus := &git.FileStatus{
				Worktree: git.Untracked,
				Staging:  git.Unmodified,
			}
			if headFile != nil {
				fileStatus.Worktree = git.Modified
			}

			patch, err := generatePatchForFile(worktree, headTree, relPath, fileStatus, headFile)
			if err == nil && patch != "" {
				diffOutput.WriteString(patch)
				diffOutput.WriteString("\n")
			}
		}

		return nil
	})

	if err != nil {
		return "", fmt.Errorf("failed to scan worktree: %w", err)
	}

	// Check for deleted files (in HEAD but not in worktree)
	if headTree != nil {
		err = headTree.Files().ForEach(func(f *object.File) error {
			relPath := f.Name
			if !worktreeFiles[relPath] {
				// File exists in HEAD but not in worktree - it was deleted
				hasChanges = true
				patch, err := generateDeletionPatch(f, relPath)
				if err == nil && patch != "" {
					diffOutput.WriteString(patch)
					diffOutput.WriteString("\n")
				}
			}
			return nil
		})
		if err != nil {
			// Ignore errors when iterating HEAD tree
		}
	}

	if !hasChanges {
		return "", nil
	}

	return diffOutput.String(), nil
}

// generatePatchForFile generates a unified diff patch for a file
func generatePatchForFile(worktree *git.Worktree, headTree *object.Tree, filePath string, fileStatus *git.FileStatus, headFile *object.File) (string, error) {
	// If headTree is nil, treat all files as new files
	if headTree == nil {
		headFile = nil
	}
	var diffOutput bytes.Buffer

	// Get HEAD content
	var headContent string
	if headFile != nil {
		headContent, _ = headFile.Contents()
	}

	// Get worktree content
	var worktreeContent string
	if fileStatus.Worktree != git.Deleted {
		file, err := worktree.Filesystem.Open(filePath)
		if err == nil {
			defer file.Close()
			content, err := io.ReadAll(file)
			if err == nil {
				worktreeContent = string(content)
			}
		}
	}

	// Write file header
	if headContent == "" {
		diffOutput.WriteString(fmt.Sprintf("--- /dev/null\n"))
		diffOutput.WriteString(fmt.Sprintf("+++ b/%s\n", filePath))
	} else {
		diffOutput.WriteString(fmt.Sprintf("--- a/%s\n", filePath))
		diffOutput.WriteString(fmt.Sprintf("+++ b/%s\n", filePath))
	}

	// Generate unified diff using line-by-line comparison
	if headFile != nil {
		// Modified or existing file
		headLines := strings.Split(headContent, "\n")
		worktreeLines := strings.Split(worktreeContent, "\n")

		// Simple unified diff format
		diffOutput.WriteString(fmt.Sprintf("@@ -1,%d +1,%d @@\n", len(headLines), len(worktreeLines)))
		maxLen := len(headLines)
		if len(worktreeLines) > maxLen {
			maxLen = len(worktreeLines)
		}
		for i := 0; i < maxLen; i++ {
			headLine := ""
			worktreeLine := ""
			if i < len(headLines) {
				headLine = headLines[i]
			}
			if i < len(worktreeLines) {
				worktreeLine = worktreeLines[i]
			}
			if headLine == worktreeLine {
				diffOutput.WriteString(fmt.Sprintf(" %s\n", headLine))
			} else {
				if headLine != "" {
					diffOutput.WriteString(fmt.Sprintf("-%s\n", headLine))
				}
				if worktreeLine != "" {
					diffOutput.WriteString(fmt.Sprintf("+%s\n", worktreeLine))
				}
			}
		}
	} else {
		// New file
		worktreeLines := strings.Split(worktreeContent, "\n")
		diffOutput.WriteString(fmt.Sprintf("@@ -0,0 +1,%d @@\n", len(worktreeLines)))
		for _, line := range worktreeLines {
			diffOutput.WriteString(fmt.Sprintf("+%s\n", line))
		}
	}

	return diffOutput.String(), nil
}

// generateDeletionPatch generates a patch for a deleted file
func generateDeletionPatch(headFile *object.File, filePath string) (string, error) {
	var diffOutput bytes.Buffer
	headContent, err := headFile.Contents()
	if err != nil {
		return "", err
	}

	diffOutput.WriteString(fmt.Sprintf("--- a/%s\n", filePath))
	diffOutput.WriteString(fmt.Sprintf("+++ /dev/null\n"))

	headLines := strings.Split(headContent, "\n")
	diffOutput.WriteString(fmt.Sprintf("@@ -1,%d +0,0 @@\n", len(headLines)))
	for _, line := range headLines {
		diffOutput.WriteString(fmt.Sprintf("-%s\n", line))
	}

	return diffOutput.String(), nil
}

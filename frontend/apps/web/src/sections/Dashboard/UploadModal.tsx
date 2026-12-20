import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type DragEvent,
  type ChangeEvent,
  type FormEvent,
} from "react"
import { createPortal } from "react-dom"
import {
  Upload,
  FileArchive,
  GitBranch,
  FolderOpen,
  X,
  AlertCircle,
  LoaderCircle,
  ArrowRight,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { dashboardContent, type DummyProject } from "@/config/content/dashboard"
import {
  uploadProjectZip,
  importGitProject,
  importLocalProject,
  projectItemToUi,
} from "@/api/projects"
import { isLocalMode } from "@/config/mode"
import { buildZipFromFolder, type PackedFolderResult } from "@/utils/folderZip"

interface UploadModalProps {
  isOpen: boolean
  initialTab?: SourceTab
  initialGitInput?: string
  onClose: () => void
  onProjectCreated: (newProject: DummyProject) => void
}

type SourceTab = "ZIP" | "GIT" | "LOCAL"

function inferGitRepoName(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, "")
  if (!cleaned) return ""
  const withoutTree = cleaned.replace(
    /^(https?:\/\/github\.com\/[^/]+\/[^/]+)\/tree\/.+$/i,
    "$1"
  )
  const parts = withoutTree.split("/").filter(Boolean)
  if (parts.length < 2) return ""
  const last = parts[parts.length - 1]
  return last.replace(/\.git$/i, "")
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function UploadModal({
  isOpen,
  initialTab = "GIT",
  initialGitInput = "",
  onClose,
  onProjectCreated,
}: UploadModalProps) {
  const { uploadModal } = dashboardContent
  const localMode = isLocalMode()

  const [activeTab, setActiveTab] = useState<SourceTab>(initialTab)
  const [projectName, setProjectName] = useState(() =>
    initialGitInput ? inferGitRepoName(initialGitInput) : ""
  )
  const [hasCustomName, setHasCustomName] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState("Analyzing your project…")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // ZIP state
  const [rawFile, setRawFile] = useState<File | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)

  // Git state
  const [gitInput, setGitInput] = useState(initialGitInput)

  // Local folder state
  const [localPath, setLocalPath] = useState("")
  const [packedFolder, setPackedFolder] = useState<PackedFolderResult | null>(
    null
  )

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialogRef.current?.querySelector<HTMLButtonElement>("[role='tab']")?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [isOpen])

  const handleResetAndClose = useCallback(() => {
    setActiveTab("ZIP")
    setProjectName("")
    setHasCustomName(false)
    setRawFile(null)
    setGitInput("")
    setLocalPath("")
    setPackedFolder(null)
    setErrorMessage(null)
    setIsLoading(false)
    setLoadingLabel("Analyzing your project…")
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isLoading) {
        handleResetAndClose()
      }
      if (e.key === "Tab") {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled):not([type='file']), [tabindex='0']"
        )
        if (!controls?.length) {
          e.preventDefault()
          dialogRef.current?.focus()
          return
        }
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleResetAndClose, isLoading, isOpen])

  if (!isOpen) return null

  const switchTab = (tab: SourceTab) => {
    if (isLoading) return
    setActiveTab(tab)
    setErrorMessage(null)
  }

  const handleFileChosen = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setErrorMessage("Please select a .zip archive containing Python code.")
      return
    }
    setErrorMessage(null)
    setRawFile(file)
    if (!hasCustomName) {
      setProjectName(file.name.replace(/\.zip$/i, ""))
    }
  }

  const handleFolderChosen = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0) return

    setErrorMessage(null)
    setIsLoading(true)
    setLoadingLabel("Reading Python files from folder…")
    try {
      const packed = await buildZipFromFolder(fileList)
      setPackedFolder(packed)
      setLocalPath("")
      if (!hasCustomName) {
        setProjectName(packed.folderName)
      }
    } catch (err: unknown) {
      setPackedFolder(null)
      setErrorMessage(
        err instanceof Error ? err.message : "Could not read selected folder."
      )
    } finally {
      setIsLoading(false)
      setLoadingLabel("Analyzing your project…")
      e.target.value = ""
    }
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileChosen(e.dataTransfer.files[0])
    }
  }

  const handleNativeZipChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileChosen(e.target.files[0])
    }
    e.target.value = ""
  }

  const handleGitChange = (val: string) => {
    setGitInput(val)
    setErrorMessage(null)
    if (!hasCustomName) {
      const guessed = inferGitRepoName(val)
      setProjectName(guessed)
    }
  }

  const handleLocalPathChange = (val: string) => {
    setLocalPath(val)
    setPackedFolder(null)
    setErrorMessage(null)
    if (!hasCustomName) {
      const trimmed = val.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, "")
      const segs = trimmed.split(/[\\/]/).filter(Boolean)
      setProjectName(segs.length > 0 ? segs[segs.length - 1] : "")
    }
  }

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (isLoading) return

    if (activeTab === "ZIP") {
      if (!rawFile) {
        fileInputRef.current?.click()
        return
      }
      setIsLoading(true)
      setLoadingLabel("Analyzing your project…")
      setErrorMessage(null)
      try {
        const created = await uploadProjectZip(rawFile, projectName)
        onProjectCreated(projectItemToUi(created, 0))
        handleResetAndClose()
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to analyze project archive."
        )
      } finally {
        setIsLoading(false)
      }
      return
    }

    if (activeTab === "GIT") {
      if (!gitInput.trim()) {
        setErrorMessage("Enter a public git repository URL or owner/repo.")
        return
      }
      setIsLoading(true)
      setLoadingLabel("Downloading repository and running analysis…")
      setErrorMessage(null)
      try {
        const created = await importGitProject(gitInput, projectName)
        onProjectCreated(projectItemToUi(created, 0))
        handleResetAndClose()
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to import and analyze repository."
        )
      } finally {
        setIsLoading(false)
      }
      return
    }

    // LOCAL tab
    if (packedFolder) {
      setIsLoading(true)
      setLoadingLabel("Uploading Python files and running analysis…")
      setErrorMessage(null)
      try {
        const created = await uploadProjectZip(packedFolder.file, projectName)
        onProjectCreated(projectItemToUi(created, 0))
        handleResetAndClose()
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to analyze folder."
        )
      } finally {
        setIsLoading(false)
      }
      return
    }

    if (localMode && localPath.trim()) {
      setIsLoading(true)
      setLoadingLabel("Analyzing local folder…")
      setErrorMessage(null)
      try {
        const created = await importLocalProject(localPath, projectName)
        onProjectCreated(projectItemToUi(created, 0))
        handleResetAndClose()
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to analyze local folder."
        )
      } finally {
        setIsLoading(false)
      }
      return
    }

    folderInputRef.current?.click()
  }

  const tabs: Array<{ id: SourceTab; label: string; icon: typeof FileArchive }> =
    [
      { id: "GIT", label: uploadModal.tabs.git, icon: GitBranch },
      { id: "ZIP", label: uploadModal.tabs.zip, icon: FileArchive },
      { id: "LOCAL", label: uploadModal.tabs.local, icon: FolderOpen },
    ]

  const submitLabel = (() => {
    if (isLoading) return "Analyzing…"
    if (activeTab === "ZIP") {
      return rawFile ? uploadModal.submitReady : "Choose ZIP file"
    }
    if (activeTab === "GIT") {
      return uploadModal.git.submit
    }
    if (packedFolder || (localMode && localPath.trim())) {
      return uploadModal.local.submit
    }
    return uploadModal.local.pickerBtn
  })()

  const privacyText =
    activeTab === "GIT" ? uploadModal.git.privacyNote : uploadModal.privacyNote

  return createPortal(
    <div
      onClick={() => {
        if (!isLoading) handleResetAndClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0e11]/45 p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-busy={isLoading}
        aria-labelledby="upload-title"
        className="relative flex max-h-[90dvh] w-full max-w-[560px] flex-col gap-5 overflow-y-auto border border-ink bg-surface-white p-6 text-left md:p-8"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="size-1.5 rounded-full bg-accent" />
              {uploadModal.tag}
            </span>
            <h3
              id="upload-title"
              className="mt-1 font-serif text-2xl font-medium tracking-[-0.02em] text-ink"
            >
              {uploadModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isLoading) handleResetAndClose()
            }}
            aria-label={uploadModal.closeAria}
            disabled={isLoading}
            className="flex size-8 cursor-pointer items-center justify-center border border-hairline text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper disabled:opacity-50"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Source tabs */}
        <div
          role="tablist"
          aria-label="Project source"
          className="grid grid-cols-3 border-b border-hairline"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={isLoading}
                onClick={() => switchTab(tab.id)}
                className={`-mb-px flex cursor-pointer items-center justify-center gap-2 border-b-2 px-3 py-2.5 font-sans text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                  isActive
                    ? "border-accent text-ink"
                    : "border-transparent text-muted-foreground hover:text-ink"
                }`}
              >
                <Icon
                  className={`size-4 ${isActive ? "text-accent" : "text-muted-foreground"}`}
                  strokeWidth={1.6}
                />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* Error message */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[2px] border border-destructive/30 bg-danger-soft p-3 text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
              <p className="font-sans text-xs leading-relaxed">{errorMessage}</p>
            </div>
          )}

          {/* Active Source Panel */}
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-3 rounded-[2px] border border-hairline bg-surface-container-low p-5"
            >
              <LoaderCircle className="size-5 shrink-0 animate-spin text-accent" />
              <div>
                <p className="text-sm font-medium text-ink">{loadingLabel}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Please keep this window open while analysis finishes.
                </p>
              </div>
            </div>
          ) : activeTab === "ZIP" ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Choose a Python project ZIP archive"
                accept=".zip"
                onChange={handleNativeZipChange}
                className="hidden"
              />
              {!rawFile ? (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  aria-label="Choose a Python project ZIP archive"
                  onKeyDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault()
                      fileInputRef.current?.click()
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-[2px] border border-dashed px-6 py-10 text-center transition-colors ${
                    isDragOver
                      ? "border-accent bg-accent-soft"
                      : "border-hairline-strong bg-surface-container-low/60 hover:border-ink hover:bg-row-hover"
                  }`}
                >
                  <Upload className="mb-3 size-6 text-ink" strokeWidth={1.5} />
                  <p className="mb-1 font-sans text-sm font-medium text-ink">
                    {uploadModal.dropzone.idlePrimary}{" "}
                    <span className="rounded-[2px] border border-hairline bg-surface-white px-1.5 py-0.5 font-mono text-xs text-accent">
                      {uploadModal.dropzone.idleBadge}
                    </span>{" "}
                    {uploadModal.dropzone.idleSecondary}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {uploadModal.dropzone.constraint}
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-[2px] border border-hairline bg-surface-container-low/50 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileArchive
                      className="size-5 shrink-0 text-accent"
                      strokeWidth={1.6}
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-mono text-sm font-medium text-ink">
                        {rawFile.name}
                      </span>
                      <span className="font-sans text-xs text-muted-foreground">
                        {formatBytes(rawFile.size)} ·{" "}
                        {uploadModal.fileSelected.metaSuffix}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRawFile(null)
                      if (!hasCustomName) setProjectName("")
                    }}
                    className="cursor-pointer rounded-[2px] border border-hairline bg-surface-white px-2.5 py-1 font-sans text-xs font-medium text-ink transition-colors hover:border-destructive/40 hover:bg-danger-soft hover:text-destructive"
                  >
                    {uploadModal.fileSelected.removeBtn}
                  </button>
                </div>
              )}
            </>
          ) : activeTab === "GIT" ? (
            <div className="space-y-2">
              <label
                htmlFor="git-repo-input"
                className="block font-sans text-xs font-semibold text-ink"
              >
                {uploadModal.git.label}
              </label>
              <input
                id="git-repo-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={gitInput}
                onChange={(e) => handleGitChange(e.target.value)}
                placeholder={uploadModal.git.placeholder}
                className="w-full font-mono text-sm"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                {uploadModal.git.hint}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <input
                ref={folderInputRef}
                type="file"
                aria-label="Choose a local Python project folder"
                multiple
                onChange={handleFolderChosen}
                className="hidden"
                {...({ webkitdirectory: "", directory: "" } as Record<
                  string,
                  string
                >)}
              />

              {localMode && !packedFolder && (
                <div className="space-y-2">
                  <label
                    htmlFor="local-path-input"
                    className="block font-sans text-xs font-semibold text-ink"
                  >
                    {uploadModal.local.pathLabel}
                  </label>
                  <input
                    id="local-path-input"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={localPath}
                    onChange={(e) => handleLocalPathChange(e.target.value)}
                    placeholder={uploadModal.local.pathPlaceholder}
                    className="w-full font-mono text-sm"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {uploadModal.local.pathHint}
                  </p>
                </div>
              )}

              {localMode && !packedFolder && (
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-hairline" />
                  <span className="font-mono text-xs text-muted-foreground">
                    {uploadModal.local.divider}
                  </span>
                  <span className="h-px flex-1 bg-hairline" />
                </div>
              )}

              {packedFolder ? (
                <div className="flex items-center justify-between gap-3 rounded-[2px] border border-hairline bg-surface-container-low/50 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <FolderOpen
                      className="size-5 shrink-0 text-accent"
                      strokeWidth={1.6}
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-mono text-sm font-medium text-ink">
                        {packedFolder.folderName}
                      </span>
                      <span className="font-sans text-xs text-muted-foreground">
                        {packedFolder.fileCount} Python file
                        {packedFolder.fileCount === 1 ? "" : "s"} ·{" "}
                        {formatBytes(packedFolder.totalBytes)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPackedFolder(null)
                      if (!hasCustomName) setProjectName("")
                    }}
                    className="cursor-pointer rounded-[2px] border border-hairline bg-surface-white px-2.5 py-1 font-sans text-xs font-medium text-ink transition-colors hover:border-destructive/40 hover:bg-danger-soft hover:text-destructive"
                  >
                    {uploadModal.folderSelected.removeBtn}
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => folderInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault()
                      folderInputRef.current?.click()
                    }
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-[2px] border border-dashed border-hairline-strong bg-surface-container-low/60 px-6 py-7 text-center transition-colors hover:border-ink hover:bg-row-hover"
                >
                  <FolderOpen
                    className="mb-2.5 size-6 text-ink"
                    strokeWidth={1.5}
                  />
                  <p className="font-sans text-sm font-medium text-ink">
                    {uploadModal.local.pickerLabel}
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    {uploadModal.local.pickerHint}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Optional project name override */}
          {!isLoading && (
            <div className="space-y-1.5 border-t border-hairline pt-4">
              <label
                htmlFor="project-name-input"
                className="block font-sans text-xs font-semibold text-ink"
              >
                {uploadModal.slugLabel}
              </label>
              <input
                id="project-name-input"
                type="text"
                value={projectName}
                onChange={(e) => {
                  const val = e.target.value
                  setProjectName(val)
                  setHasCustomName(val.trim().length > 0)
                }}
                placeholder={uploadModal.slugPlaceholder}
                className="w-full font-sans text-sm"
              />
            </div>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            {privacyText}
          </p>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!isLoading) handleResetAndClose()
              }}
              disabled={isLoading}
            >
              {uploadModal.cancelBtn}
            </Button>

            <Button type="submit" disabled={isLoading}>
              <span>{submitLabel}</span>
              {!isLoading && (
                <ArrowRight className="size-4 transition-transform duration-150 group-hover/button:translate-x-0.5" />
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}

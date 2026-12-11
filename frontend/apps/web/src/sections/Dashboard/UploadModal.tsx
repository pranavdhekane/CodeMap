import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type DragEvent,
  type ChangeEvent,
} from "react"
import { Upload, FileArchive, X, AlertCircle, LoaderCircle } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { dashboardContent, type DummyProject } from "@/config/content/dashboard"
import { uploadProjectZip, projectItemToUi } from "@/api/projects"

interface UploadModalProps {
  isOpen: boolean
  onClose: () => void
  onProjectCreated: (newProject: DummyProject) => void
}

type ModalStage = "IDLE" | "SELECTED" | "LOADING"

export function UploadModal({
  isOpen,
  onClose,
  onProjectCreated,
}: UploadModalProps) {
  const { uploadModal } = dashboardContent

  const [stage, setStage] = useState<ModalStage>("IDLE")
  const [projectName, setProjectName] = useState("")
  const [rawFile, setRawFile] = useState<File | null>(null)
  const [selectedFile, setSelectedFile] = useState<{
    name: string
    sizeFormatted: string
    sizeBytes: number
  } | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const previousFocus = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialogRef.current
      ?.querySelector<HTMLInputElement>("input[type='text']")
      ?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [isOpen])

  const handleResetAndClose = useCallback(() => {
    setStage("IDLE")
    setRawFile(null)
    setSelectedFile(null)
    setErrorMessage(null)
    setProjectName("")
    onClose()
  }, [onClose])

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && stage !== "LOADING") {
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
  }, [handleResetAndClose, stage])

  if (!isOpen) return null

  const handleFileChosen = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setErrorMessage("Please select a .zip archive containing Python code.")
      return
    }

    setErrorMessage(null)
    setRawFile(file)
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
    const formatted =
      file.size > 1024 * 1024
        ? `${sizeMb} MB`
        : `${Math.round(file.size / 1024)} KB`

    setSelectedFile({
      name: file.name,
      sizeFormatted: formatted,
      sizeBytes: file.size,
    })

    if (!projectName.trim()) {
      const cleanName = file.name.replace(/\.zip$/i, "")
      setProjectName(cleanName)
    }

    setStage("SELECTED")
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

  const handleNativeChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileChosen(e.target.files[0])
    }
  }

  const handleStartAnalysis = async () => {
    if (stage === "IDLE") {
      fileInputRef.current?.click()
      return
    }

    if (stage === "SELECTED" && rawFile) {
      setStage("LOADING")
      setErrorMessage(null)

      try {
        const createdProject = await uploadProjectZip(rawFile, projectName)

        const uiProject = projectItemToUi(createdProject, 0)
        onProjectCreated(uiProject)
        handleResetAndClose()
      } catch (err: unknown) {
        setStage("SELECTED")
        const message =
          err instanceof Error
            ? err.message
            : "Failed to analyze project archive"
        setErrorMessage(message)
      }
    }
  }

  return (
    <div
      onClick={() => {
        if (stage !== "LOADING") handleResetAndClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 transition-opacity"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-busy={stage === "LOADING"}
        aria-labelledby="upload-title"
        className="relative flex max-h-[90dvh] w-full max-w-[560px] flex-col gap-6 overflow-y-auto rounded-xl border border-hairline bg-surface-white p-6 text-left transition-all md:p-8"
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <span className="font-sans text-xs tracking-normal text-muted-foreground">
              {uploadModal.tag}
            </span>
            <h3
              id="upload-title"
              className="font-sans text-xl font-bold tracking-tight text-ink md:text-2xl"
            >
              {uploadModal.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              if (stage !== "LOADING") handleResetAndClose()
            }}
            aria-label={uploadModal.closeAria}
            disabled={stage === "LOADING"}
            className="flex size-8 cursor-pointer items-center justify-center border border-hairline font-sans text-sm text-ink transition-colors hover:bg-row-hover"
          >
            <X className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/25 bg-danger-soft p-3 text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="font-sans text-xs leading-tight">{errorMessage}</p>
          </div>
        )}

        {/* Form Field: Project Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="project-name-input"
            className="block font-sans text-xs font-bold tracking-normal text-ink"
          >
            {uploadModal.slugLabel}
          </label>
          <input
            id="project-name-input"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            disabled={stage === "LOADING"}
            placeholder={uploadModal.slugPlaceholder}
            className="w-full py-1.5 font-sans text-[14px] text-ink placeholder:text-muted-foreground focus:border-accent"
          />
        </div>

        {/* Modal Stage 1: Idle Dropzone */}
        {stage === "IDLE" && (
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
            className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed p-8 text-center transition-colors ${
              isDragOver
                ? "border-accent bg-surface-container-low"
                : "border-hairline bg-surface-container-low/40 hover:border-accent hover:bg-surface-container-low"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Choose a Python project ZIP archive"
              accept=".zip"
              onChange={handleNativeChange}
              className="hidden"
            />
            <Upload className="mb-3 size-7 text-ink" strokeWidth={1.5} />
            <p className="mb-1 font-sans text-base font-medium text-ink">
              {uploadModal.dropzone.idlePrimary}{" "}
              <span className="border border-hairline bg-surface-container px-1 py-0.5 font-sans text-sm">
                {uploadModal.dropzone.idleBadge}
              </span>{" "}
              {uploadModal.dropzone.idleSecondary}
            </p>
            <p className="font-sans text-xs text-muted-foreground">
              {uploadModal.dropzone.constraint}
            </p>
          </div>
        )}

        {/* Modal Stage 2: File Selected */}
        {stage === "SELECTED" && selectedFile && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface-white p-4">
            <div className="flex items-center gap-3">
              <FileArchive
                className="size-6 shrink-0 text-ink"
                strokeWidth={1.5}
              />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-sans text-sm font-medium text-ink">
                  {selectedFile.name}
                </span>
                <span className="font-sans text-xs text-muted-foreground">
                  {selectedFile.sizeFormatted} ·{" "}
                  {uploadModal.fileSelected.metaSuffix}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRawFile(null)
                setSelectedFile(null)
                setStage("IDLE")
              }}
              className="cursor-pointer border border-hairline px-2 py-1 font-sans text-xs text-ink transition-colors hover:border-destructive/25 hover:bg-danger-soft hover:text-destructive"
            >
              {uploadModal.fileSelected.removeBtn}
            </button>
          </div>
        )}

        {stage === "LOADING" && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-lg border border-hairline bg-surface-container-low p-5"
          >
            <LoaderCircle className="size-5 shrink-0 animate-spin text-accent" />
            <div>
              <p className="text-sm font-medium">Analyzing your project…</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Please keep this window open while the analysis completes.
              </p>
            </div>
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Your project is read for analysis. Source code is never executed.
        </p>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            variant="outline"
            onClick={() => {
              if (stage !== "LOADING") handleResetAndClose()
            }}
            disabled={stage === "LOADING"}
            className="cursor-pointer border-hairline px-4 py-2.5 font-sans text-xs font-bold tracking-normal text-ink hover:border-ink hover:bg-row-hover"
          >
            {uploadModal.cancelBtn}
          </Button>

          <Button
            onClick={handleStartAnalysis}
            disabled={stage === "LOADING"}
            className="gap-2"
          >
            {stage === "LOADING" ? (
              <span>Analyzing…</span>
            ) : stage === "SELECTED" ? (
              <>
                <span>{uploadModal.submitReady}</span>
                <span className="transition-transform duration-150">→</span>
              </>
            ) : (
              <>
                <span>Choose ZIP file</span>
                <span className="transition-transform duration-150">→</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

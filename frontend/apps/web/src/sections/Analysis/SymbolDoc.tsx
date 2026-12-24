import { Fragment, type ReactNode } from "react"
import type { DocStep, RunSymbol, SymbolDoc } from "@/api/projects"
import { pluralize } from "@/utils/format"
import { SymbolLink } from "./parts"
import { FROM_CODE_NOTE } from "./docModel"

/** The generated documentation of one symbol: description, inputs, results and steps. */

/** Longer step lists start closed, so a page stays easy to scan. */
const OPEN_STEPS = 12

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="bg-surface-container-low px-1 py-0.5 font-mono text-[13px] break-words text-ink">
      {children}
    </code>
  )
}

/** Text with `code` between backticks. */
export function DocText({ children }: { children: string }) {
  return children
    .split(/`([^`]+)`/)
    .map((part, i) =>
      i % 2 ? <Code key={i}>{part}</Code> : <Fragment key={i}>{part}</Fragment>
    )
}

/** What it does: the authors' own notes in full, or the generated summary. */
export function Description({ symbol }: { symbol: RunSymbol }) {
  const doc = symbol.details?.doc
  if (symbol.docstring) {
    return (
      <p className="max-w-3xl text-base whitespace-pre-line text-ink">
        {symbol.docstring}
      </p>
    )
  }
  if (!doc) return null
  return (
    <p className="max-w-3xl text-base text-ink">
      <DocText>{doc.summary}</DocText>{" "}
      <span
        title={FROM_CODE_NOTE}
        className="text-xs whitespace-nowrap text-muted-foreground"
      >
        (from the code)
      </span>
    </p>
  )
}

function DocRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0 space-y-1.5 text-ink">{children}</div>
    </div>
  )
}

function Names({
  items,
}: {
  items: NonNullable<SymbolDoc["params"] | SymbolDoc["attributes"]>
}) {
  return items.map((item) => (
    <p key={item.name}>
      <Code>{item.name}</Code>
      {item.type && (
        <span className="ml-2 font-mono text-[13px] break-words text-muted-foreground">
          {item.type}
        </span>
      )}
      {"optional" in item && item.optional && (
        <span className="ml-2 text-xs text-muted-foreground">optional</span>
      )}
      {"about" in item && item.about && (
        <span className="ml-2">
          <DocText>{item.about}</DocText>
        </span>
      )}
    </p>
  ))
}

/** Inputs, results, errors and side effects. Rows without content are left out. */
export function DocFacts({ doc }: { doc: SymbolDoc }) {
  return (
    <>
      {doc.constants && (
        <DocRow label="Constants">
          <p className="flex flex-wrap gap-1.5">
            {doc.constants.map((name) => (
              <Code key={name}>{name}</Code>
            ))}
          </p>
        </DocRow>
      )}
      {doc.attributes && (
        <DocRow label="Holds">
          <Names items={doc.attributes} />
        </DocRow>
      )}
      {doc.params && (
        <DocRow label="Takes">
          <Names items={doc.params} />
        </DocRow>
      )}
      {doc.returns && (
        <DocRow label="Gives back">
          {doc.returns.map((text) => (
            <p key={text}>
              <DocText>{text}</DocText>
            </p>
          ))}
        </DocRow>
      )}
      {doc.raises && (
        <DocRow label="Can fail with">
          {doc.raises.map(({ type, when }) => (
            <p key={type + when}>
              <Code>{type}</Code>
              {when && (
                <>
                  {" "}
                  if <DocText>{when}</DocText>
                </>
              )}
            </p>
          ))}
        </DocRow>
      )}
      {doc.effects && (
        <DocRow label="Side effects">
          {doc.effects.map((text) => (
            <p key={text}>
              <DocText>{text}</DocText>
            </p>
          ))}
        </DocRow>
      )}
    </>
  )
}

/** What the code does, in order. Links go to the project functions a step calls. */
export function Steps({
  doc,
  title,
  onOpenSymbol,
}: {
  doc: SymbolDoc
  title: string
  onOpenSymbol: (key: string) => void
}) {
  const steps = doc.steps
  if (!steps) return null
  const total = steps.length + (doc.more_steps ?? 0)
  return (
    <details open={total <= OPEN_STEPS} className="text-sm">
      <summary className="cursor-pointer font-medium text-ink">
        {title}{" "}
        <span className="font-normal text-muted-foreground">
          ({pluralize(total, "step")})
        </span>
      </summary>
      <ol className="mt-2 border-l border-hairline">
        {steps.map((step, i) => (
          <Step key={i} step={step} onOpenSymbol={onOpenSymbol} />
        ))}
        {doc.more_steps && (
          <li className="py-1 pl-4 text-muted-foreground">
            and {pluralize(doc.more_steps, "more step")}. Open the file to see
            the rest.
          </li>
        )}
      </ol>
    </details>
  )
}

function Step({
  step,
  onOpenSymbol,
}: {
  step: DocStep
  onOpenSymbol: (key: string) => void
}) {
  return (
    <li
      style={{ paddingLeft: `${step.depth * 20 + 16}px` }}
      className="flex items-baseline gap-4 py-1 hover:bg-row-hover"
    >
      <span className="min-w-0 flex-1 text-ink">
        <DocText>{step.text}</DocText>
        {step.calls?.map((key) => (
          <span key={key} className="ml-2 whitespace-nowrap">
            <span aria-hidden className="mr-1 text-muted-foreground">
              →
            </span>
            <SymbolLink
              symbolKey={key}
              label={key.split(".").at(-1)}
              onOpen={onOpenSymbol}
            />
          </span>
        ))}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        line {step.line}
      </span>
    </li>
  )
}

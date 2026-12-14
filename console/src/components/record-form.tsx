//! A form from a list of fields, because twelve families have the same form.
//!
//! Each family declares its columns and its fields; this renders them and
//! builds the request body. The body is built two different ways on purpose,
//! because the server distinguishes them:
//!
//! - a **write** is a whole new row, so an untouched field is simply absent
//!   and the server's own default applies;
//! - a **patch** changes some columns of an existing row, so only fields that
//!   actually changed are sent — and a nullable column that was emptied is
//!   sent as an explicit `null`, which is the `Option<Option<T>>`
//!   "clear it" the DTOs spell with `deserialize_with = "double_option"`.
//!
//! Sending an unchanged field would be harmless today and wrong tomorrow: two
//! operators editing two different columns of one row would overwrite each
//! other with values neither of them typed.

import { SearchableSelect } from "@/components/searchable-select"
import { Fragment, useId, useState, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTranslation } from "react-i18next"
import { ProxyControl, type ProxySettings } from "@/components/proxy-control"
import { ErrorNotice } from "@/components/state"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { buildPatch, buildWrite, readValue, type FormField, type FormValues } from "./record-form-values"
export type { FieldKind, FormField } from "./record-form-values"

function Control({ id, required, invalid, field, values, value, onChange, original, multiple }: {
  id: string
  multiple: boolean
  required: boolean
  invalid: boolean
  original?: Record<string, unknown>
  field: FormField
  values: FormValues
  value: string | boolean
  onChange: (value: string | boolean) => void
}) {
  const { t } = useTranslation()
  const describedBy = [field.description ? `${id}-description` : "", invalid ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined
  if (field.kind === "proxy") return <ProxyControl id={id} value={value ? JSON.parse(String(value)) as ProxySettings : null} onChange={v => onChange(v ? JSON.stringify(v) : "")} scope={field.proxyScope?.(original) ?? { scope: "global" }} />
  if (field.kind === "switch") {
    return <Switch id={id} aria-describedby={describedBy} checked={Boolean(value)} onCheckedChange={(next) => onChange(next)} />
  }
  if (field.kind === "searchable") return <SearchableSelect id={id} aria-required={required} aria-invalid={invalid} aria-describedby={describedBy} label={field.label ?? t(`fields.${field.name}`)} value={String(value)} options={field.choices ?? []} source={typeof field.source === "function" ? field.source(values) : field.source} allowCustom={field.allowCustom} emptyLabel={field.emptyLabel} emptyValue={field.emptyValue} multiple={multiple} disabled={field.disabled?.(values)} onChange={onChange} />
  if (field.kind === "select") {
    const choices = field.choices ?? (field.options ?? []).map((option) => ({ value: option, label: t(`values.${option}`) }))
    return (
      <Select value={String(value) || "__unset"} onValueChange={(next) => onChange(next === "__unset" ? "" : next)}>
        <SelectTrigger id={id} aria-required={required} aria-invalid={invalid} aria-describedby={describedBy}><SelectValue placeholder={t("form.choose")} /></SelectTrigger>
        <SelectContent><SelectGroup>
          {field.nullable ? <SelectItem value="__unset">{t("form.unset")}</SelectItem> : null}
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>
          ))}
        </SelectGroup></SelectContent>
      </Select>
    )
  }
  if (field.kind === "lines" || field.kind === "json") {
    return (
      <Textarea
        id={id}
        required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        rows={3}
        autoComplete="off"
        spellCheck={false}
        value={String(value)}
        onChange={(event) => onChange(event.target.value)}
        className="font-mono"
      />
    )
  }
  const type = field.kind === "password" ? "password" : field.kind === "number" ? "number" : field.kind === "datetime" ? "datetime-local" : "text"
  return <Input id={id} type={type} required={required} aria-invalid={invalid} aria-describedby={describedBy} value={String(value)} onChange={(event) => onChange(event.target.value)} />
}

type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  fields: ReadonlyArray<FormField>
  /** The row being edited; absent when creating. */
  original?: Record<string, unknown>
  mode: "create" | "edit"
  onSubmit: (body: Record<string, unknown>) => void
  pending?: boolean
  submitDisabled?: boolean
  error?: unknown
  /** On a create, the rows one submitted body becomes; see `FormField.multiple`. */
  expand?: (body: Record<string, unknown>) => ReadonlyArray<Record<string, unknown>>
  /** Rendered under the fields, for the one-off controls a family needs. */
  extra?: ReactNode
  extraAfter?: string
  advancedExtra?: ReactNode
  advancedFields?: readonly string[]
  /** Lay short fields out two to a row. Unset, a form does so on its own once
   *  it has enough fields that a single column would be a long scroll. */
  columns?: 1 | 2
}

/**
 * The fields, seeded once per mount.
 *
 * Mounted only while the dialog is open and keyed on the row, which is what
 * replaces the effect that would otherwise re-seed on every open: an operator
 * who cancels a half-typed edit and reopens it gets the row back rather than
 * their abandoned draft, and React never has to cascade a render to do it.
 */
/** Past this many fields a single column is a long scroll; pair the short ones. */
const WIDE_FROM = 7
/** A field that needs the whole row: free text, a labelled switch, a compound control. */
const takesRow = (field: FormField) => field.kind === "json" || field.kind === "lines" || field.kind === "switch" || field.kind === "proxy" || !!field.description

/**
 * Which fields span both columns: the ones that need the width, and any short
 * field that would otherwise sit alone in a row beside an empty cell — the
 * last of an odd run, or one caught between two full-width neighbours.
 */
function fullRows(fields: FormField[], breakAfter?: string) {
  const full = new Set<string>()
  let open: FormField | null = null
  for (const field of fields) {
    if (takesRow(field)) {
      if (open) full.add(open.name)
      open = null
      full.add(field.name)
      continue
    }
    open = open ? null : field
    if (open && breakAfter === field.name) { full.add(field.name); open = null }
  }
  if (open) full.add(open.name)
  return full
}

function RecordForm({ fields, original, mode, expand, onSubmit, pending, submitDisabled, error, extra, extraAfter, advancedExtra, advancedFields, onOpenChange, columns, inline = false }: DialogProps & { inline?: boolean }) {
  const { t } = useTranslation()
  const formId = useId()
  const [values, setValues] = useState<FormValues>(() => {
    const seeded: FormValues = {}
    for (const field of fields) seeded[field.name] = readValue(field, original)
    return seeded
  })
  const offered = fields.filter((field) => (mode === "create" || !field.createOnly) && !field.hidden?.(values))

  const [invalid, setInvalid] = useState<{ name: string; message: string } | null>(null)
  const fail = (field: FormField, message: string) => {
    setInvalid({ name: field.name, message })
    requestAnimationFrame(() => {
      const control = document.getElementById(`${formId}-${field.name}`)
      const details = control?.closest("details")
      if (details) details.open = true
      control?.focus()
    })
  }
  const submit = () => {
    if (pending || submitDisabled) return
    const body: Record<string, unknown> = {}
    for (const field of offered) {
      if (field.required && mode === "create" && !String(values[field.name] ?? "").trim()) {
        fail(field, t("form.required"))
        return
      }
      try {
        Object.assign(body, mode === "create" ? buildWrite([field], values) : buildPatch([field], values, original))
      } catch {
        fail(field, t("form.invalidJson"))
        return
      }
    }
    setInvalid(null)
    onSubmit(body)
  }

  const rows = (() => {
    if (mode !== "create" || !expand) return 1
    try { return expand(buildWrite(offered, values)).length } catch { return 1 }
  })()

  const secondary = offered.filter(field => advancedFields?.includes(field.name))
  const primary = offered.filter(field => !advancedFields?.includes(field.name))
  const full = new Set([...fullRows(primary, extra ? extraAfter : undefined), ...fullRows(secondary)])
  const renderField = (field: FormField) => {
    const id = `${formId}-${field.name}`
    const label = <FieldLabel htmlFor={id}>{field.label ?? t(`fields.${field.name}`)}{field.required && mode === "create" ? <span aria-hidden className="text-destructive"> *</span> : null}</FieldLabel>
    return <Fragment key={field.name}><Field data-field-span={full.has(field.name) ? "full" : undefined} data-invalid={invalid?.name === field.name} orientation={field.kind === "switch" ? "horizontal" : "vertical"}>
      {field.description ? <FieldContent>{label}<FieldDescription id={`${id}-description`}>{field.description}</FieldDescription></FieldContent> : label}
      <Control id={id} required={!!field.required && mode === "create"} invalid={invalid?.name === field.name} field={field} multiple={mode === "create" && !!field.multiple} values={values} original={original} value={values[field.name] ?? ""} onChange={next => { setValues(current => {
        const updated: FormValues = { ...current, [field.name]: next }
        // A field this change locks is emptied: it must not carry a value the operator can no longer change.
        for (const other of fields) if (other.disabled?.(updated) && updated[other.name] !== "") updated[other.name] = ""
        return updated
      }); if (invalid?.name === field.name) setInvalid(null) }} />
      {invalid?.name === field.name ? <FieldError id={`${id}-error`}>{invalid.message}</FieldError> : null}
    </Field>{extraAfter === field.name && extra ? <div data-field-span="full">{extra}</div> : null}</Fragment>
  }
  const wide = (columns ?? (offered.length >= WIDE_FROM ? 2 : 1)) === 2
  const grid = wide ? "sm:grid-cols-2" : "sm:grid-cols-1"
  const controls = <form id={formId} noValidate onSubmit={event => { event.preventDefault(); submit() }}>
    {error ? <ErrorNotice error={error} /> : null}
    <fieldset disabled={pending}><FieldGroup className={grid}>
      {primary.map(renderField)}
      {!extraAfter && extra ? <div data-field-span="full">{extra}</div> : null}
      {secondary.length || advancedExtra ? <details data-field-span="full" className="group rounded-2xl bg-muted/50 ring-1 ring-foreground/5">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden"><ChevronRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />{t("limits.advanced")}</summary>
        <FieldGroup className={cn("px-4 pb-4", grid)}>{advancedExtra ? <div data-field-span="full">{advancedExtra}</div> : null}{secondary.map(renderField)}</FieldGroup>
      </details> : null}
    </FieldGroup></fieldset>
  </form>
  const actions = <>
    {rows > 1 ? <span className="mr-auto self-center text-sm text-muted-foreground">{t("form.batchCount", { count: rows })}</span> : null}
    {!inline ? <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>{t("actions.cancel")}</Button> : null}
    <Button type="submit" form={formId} disabled={pending || submitDisabled}>{t(mode === "create" ? "actions.create" : "actions.save")}</Button>
  </>
  return inline ? <div className="flex flex-col gap-4">{controls}<div data-slot="form-actions" className="flex justify-end gap-2">{actions}</div></div>
    : <><DialogBody className="flex flex-col gap-4">{controls}</DialogBody><DialogFooter>{actions}</DialogFooter></>

}

export function RecordDialog(props: DialogProps) {
  const { t } = useTranslation()
  const { open, onOpenChange, title, original } = props
  return (
    <Dialog open={open} onOpenChange={value => { if (!props.pending) onOpenChange(value) }}>
      <DialogContent aria-describedby={undefined} className={(props.columns ?? (props.fields.length >= WIDE_FROM ? 2 : 1)) === 2 ? "sm:max-w-2xl" : "sm:max-w-md"} closeLabel={t("actions.close")}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {open ? <RecordForm {...props} key={String(original?.id ?? "new")} /> : null}
      </DialogContent>
    </Dialog>
  )
}


/** The same patch semantics inside an existing detail panel, without a dialog. */
export function RecordEditor(props: Omit<DialogProps, "open" | "onOpenChange" | "title">) {
  return <RecordForm {...props} inline open title="" onOpenChange={() => {}} />
}

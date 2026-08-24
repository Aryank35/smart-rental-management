import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Upload } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageContainer } from '@/components/layout/page-container'
import { Skeleton } from '@/components/ui/skeleton'
import { downloadDocument } from '@/features/tenant/api'
import { uploadMyDocument } from '@/features/utility/api'
import { tenantKeys, useDocuments } from '@/features/tenant/queries'
import { documentCategoryLabels, formatBytes } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'
import { formatDate } from '@/lib/utils'

function triggerDownload(fileName: string, dataUrl: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function TenantDocumentsPage() {
  const documents = useDocuments()

  const download = useMutation({
    mutationFn: (id: string) => downloadDocument(id),
    onSuccess: (doc) => triggerDownload(doc.fileName, doc.dataUrl),
    onError: (err: Error) => toast.error(err.message),
  })

  const [uploadOpen, setUploadOpen] = useState(false)

  return (
    <PageContainer
      title="Documents"
      description="Files shared with you, and documents you upload yourself."
      actions={
        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="size-4" />
          Upload document
        </Button>
      }
    >
      {documents.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load documents</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-4">
            Please try again in a moment.
            <Button size="sm" variant="outline" onClick={() => documents.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : documents.isLoading || !documents.data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[120px] rounded-lg" />
          ))}
        </div>
      ) : documents.data.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents yet"
          description="Agreements and files shared with you will appear here."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {documents.data.map((d) => (
            <Card key={d.id}>
              <CardContent className="flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="size-5" />
                  </span>
                  <Badge variant="secondary">{documentCategoryLabels[d.category]}</Badge>
                </div>
                <h3 className="mt-3 truncate font-semibold">{d.title}</h3>
                <p className="truncate text-xs text-muted-foreground">{d.fileName}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatBytes(d.sizeBytes)} · {formatDate(d.createdAt)}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 w-full"
                  loading={download.isPending && download.variables === d.id}
                  onClick={() => download.mutate(d.id)}
                >
                  <Download className="size-4" />
                  Download
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <UploadOwnDocumentModal open={uploadOpen} onOpenChange={setUploadOpen} />
    </PageContainer>
  )
}

/**
 * Upload a document — typically the Aadhaar that was optional at registration.
 * It is visible to the property manager and to this tenant only.
 */
function UploadOwnDocumentModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('Aadhaar')
  const [category, setCategory] = useState<'id-proof' | 'agreement' | 'other'>('id-proof')
  const [file, setFile] = useState<{
    name: string
    type: string
    size: number
    dataUrl: string
  } | null>(null)

  const reset = () => {
    setTitle('Aadhaar')
    setCategory('id-proof')
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 3 * 1024 * 1024) {
      toast.error('File is too large. Please keep it under 3 MB.')
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () =>
      setFile({
        name: f.name,
        type: f.type || 'application/octet-stream',
        size: f.size,
        dataUrl: reader.result as string,
      })
    reader.readAsDataURL(f)
  }

  const mutation = useMutation({
    mutationFn: () =>
      uploadMyDocument({
        title: title.trim(),
        category,
        fileName: file!.name,
        mimeType: file!.type,
        dataUrl: file!.dataUrl,
        sizeBytes: file!.size,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tenantKeys.documents() })
      toast.success('Document uploaded.')
      reset()
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Upload a document</ModalTitle>
          <ModalDescription>
            Files up to 3 MB. Only you and your property manager can see it.
          </ModalDescription>
        </ModalHeader>
        <div className="space-y-4">
          <FormField label="File" required>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={onFile}
              className="block w-full text-sm text-muted-foreground file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:opacity-90"
            />
            {file && (
              <p className="mt-1 text-xs text-muted-foreground">
                {file.name} · {formatBytes(file.size)}
              </p>
            )}
          </FormField>
          <FormField label="Title" htmlFor="own-doc-title" required>
            <Input id="own-doc-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <FormField label="Type">
            <Select value={category} onValueChange={(v) => setCategory(v as typeof category)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="id-proof">ID proof (Aadhaar, PAN…)</SelectItem>
                <SelectItem value="agreement">Agreement</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <ModalFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              loading={mutation.isPending}
              disabled={!file || title.trim().length < 2}
              onClick={() => mutation.mutate()}
            >
              Upload
            </Button>
          </ModalFooter>
        </div>
      </ModalContent>
    </Modal>
  )
}

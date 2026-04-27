"use client";

import { formatDistanceToNow } from "date-fns";
import {
  Eye,
  FileText,
  MoreHorizontal,
  RefreshCcw,
  Trash2,
} from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const statusConfig = {
  ready: {
    label: "Ready",
    className:
      "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  },
  processing: {
    label: "Processing",
    className:
      "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  },
  uploading: {
    label: "Uploading",
    className:
      "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  },
  error: {
    label: "Error",
    className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  },
} as const;

function StatusBadge({ doc }: { doc: Doc<"documents"> }) {
  const config = statusConfig[doc.status];
  const badge = (
    <Badge variant="outline" className={config.className}>
      {config.label}
    </Badge>
  );

  if (doc.status === "error" && doc.errorMessage) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>{badge}</TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <p>{doc.errorMessage}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return badge;
}

interface DocumentTableProps {
  documents: Doc<"documents">[] | undefined;
  onDeleteRequest: (doc: Doc<"documents">) => void;
  onPreviewRequest: (doc: Doc<"documents">) => void;
  onRetryRequest: (doc: Doc<"documents">) => void;
}

export function DocumentTable({
  documents,
  onDeleteRequest,
  onPreviewRequest,
  onRetryRequest,
}: DocumentTableProps) {
  if (documents === undefined) {
    return (
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden md:table-cell">Chunks</TableHead>
              <TableHead className="hidden md:table-cell">Uploaded</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell>
                  <Skeleton className="h-4 w-40" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-5 w-16" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-5 w-20" />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <Skeleton className="h-4 w-8" />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <Skeleton className="h-4 w-24" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-8 w-8" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-16 text-center">
        <FileText className="text-muted-foreground mb-4 size-12" />
        <h3 className="text-lg font-medium">No documents uploaded yet</h3>
        <p className="text-muted-foreground mt-1 text-sm">
          Upload course documents to enable AI-powered Q&A.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden md:table-cell">Chunks</TableHead>
            <TableHead className="hidden md:table-cell">Uploaded</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => (
            <TableRow key={doc._id}>
              <TableCell className="font-medium">{doc.title}</TableCell>
              <TableCell>
                {doc.category ? (
                  <Badge variant="secondary" className="capitalize">
                    {doc.category}
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <StatusBadge doc={doc} />
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {doc.chunkCount}
              </TableCell>
              <TableCell className="text-muted-foreground hidden md:table-cell">
                {formatDistanceToNow(doc.uploadedAt, { addSuffix: true })}
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs">
                      <MoreHorizontal />
                      <span className="sr-only">Actions</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onPreviewRequest(doc)}>
                      <Eye />
                      Preview text
                    </DropdownMenuItem>
                    {doc.status === "error" && (
                      <DropdownMenuItem onClick={() => onRetryRequest(doc)}>
                        <RefreshCcw />
                        Retry processing
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDeleteRequest(doc)}
                    >
                      <Trash2 />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

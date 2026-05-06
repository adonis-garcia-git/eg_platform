import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function sanitizeChatTitle(title: string | null | undefined): string {
  return (title ?? "")
    .replace(/^#+\s*/, "")
    .replace(/^["']|["']$/g, "")
    .replace(/^#+\s*/, "")
    .trim();
}

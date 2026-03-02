declare module "mammoth" {
  interface Result {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  export function extractRawText(options: { buffer: Buffer }): Promise<Result>;
  export function convertToHtml(options: { buffer: Buffer }): Promise<Result>;
}

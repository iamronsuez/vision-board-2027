// Server-sent events for streaming Nova's reply (coach + iterate op `nova`).
// Protocol (one JSON object per `data:` line):
//   {type:"reply", delta}               — next piece of Nova's reply text
//   {type:"ideas", ideas}               — coach: ideas finished so far (grows while Claude writes)
//   {type:"done", ...body}              — same body the JSON endpoint returns
//   {type:"error", status, error}       — same as the JSON endpoint's {error} + HTTP status
import { corsHeaders } from "./cors.ts";

/** The client asks for a stream with `Accept: text/event-stream`; anything else gets plain JSON. */
export function wantsStream(req: Request): boolean {
  return (req.headers.get("accept") ?? "").includes("text/event-stream");
}

export type Emit = (event: Record<string, unknown>) => void;

/**
 * Runs `handler` (which returns the normal JSON Response) while streaming reply deltas,
 * then forwards its final body as a `done` or `error` event. If the browser disconnects,
 * the handler keeps running so the version is still created.
 */
export function sseResponse(
  handler: (onReply: (delta: string) => void, emit: Emit) => Promise<Response>,
): Response {
  const enc = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit: Emit = (event) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };
      try {
        const res = await handler((delta) => emit({ type: "reply", delta }), emit);
        const body = await res.json().catch(() => ({}));
        emit(res.ok ? { type: "done", ...body } : { type: "error", status: res.status, ...body });
      } catch (err) {
        emit({ type: "error", status: 500, error: err instanceof Error ? err.message : "Error inesperado" });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, {
    headers: {
      ...corsHeaders,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

// Tiny phase timer: one JSON log line per request, e.g.
// {"fn":"iterate","op":"nova","auth":120,"plan_first_token":2100,"plan_reply_done":3400,"plan_done":9800,...}
export class Timing {
  private t0 = performance.now();
  readonly marks: Record<string, number | string> = {};
  constructor(readonly fn: string) {}
  mark(name: string) {
    if (!(name in this.marks)) this.marks[name] = Math.round(performance.now() - this.t0);
  }
  set(name: string, value: number | string) {
    this.marks[name] = typeof value === "number" ? Math.round(value) : value;
  }
  since() {
    return performance.now() - this.t0;
  }
  log() {
    this.mark("total");
    console.log(JSON.stringify({ timing: this.fn, ...this.marks }));
  }
}

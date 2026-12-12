import process from "node:process";

// Tiny phase timer: one JSON log line per request, e.g.
// {"fn":"iterate","op":"nova","auth":120,"plan_first_token":2100,"plan_reply_done":3400,"plan_done":9800,...}
export class Timing {
  private t0 = performance.now();
  readonly marks: Record<string, number | string> = {};
  constructor(readonly fn: string) {}
  private cpu0 = 0; // absolute worker CPU (ms), so late logs show the running total
  mark(name: string) {
    if (!(name in this.marks)) {
      this.marks[name] = Math.round(performance.now() - this.t0);
      this.marks[`${name}_cpu`] = Math.round(cpuMs() - this.cpu0);
    }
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

/** CPU time used by this worker so far (ms); the platform stops a worker at ~2 s. */
function cpuMs(): number {
  try {
    const u = process.cpuUsage();
    return (u.user + u.system) / 1000;
  } catch {
    return 0;
  }
}

import { DurableObject } from "cloudflare:workers";

// One shared demo instance, stopped after five minutes without requests.
export class InterviewDemo extends DurableObject {
  monitoring;

  async fetch(request) {
    const container = this.ctx.container;
    try {
      if (!container.running) {
        container.start({
          image: container.images.base,
          instance: "lite",
          enableInternet: false,
        });
      }
      await container.setInactivityTimeout(5 * 60 * 1000);
      if (!this.monitoring) {
        this.monitoring = container.monitor()
          .catch((error) => console.error("Demo container stopped:", error))
          .finally(() => { this.monitoring = undefined; });
        this.ctx.waitUntil(this.monitoring);
      }

      const port = container.getTcpPort(8000);
      let ready = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          const health = await port.fetch("http://container/api/health", {
            signal: AbortSignal.timeout(1000),
          });
          await health.body?.cancel();
          if (health.ok) {
            ready = true;
            break;
          }
        } catch {
          // The Python server may still be starting on a cold request.
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (!ready) throw new Error("Demo server startup timed out");
      const target = new URL(request.url);
      target.protocol = "http:";
      target.host = "container";
      const forwarded = new Request(target, request);
      forwarded.headers.delete("host");
      return await port.fetch(forwarded);
    } catch (error) {
      console.error(error);
      return Response.json(
        { detail: "The interview demo is starting. Please refresh in a few seconds." },
        { status: 503, headers: { "Retry-After": "5" } },
      );
    }
  }
}

export default {
  fetch(request, env) {
    return env.DEMO.getByName("interview-demo").fetch(request);
  },
};

# Cloudflare interview demo

This deployment bundles the React build, FastAPI and a seeded SQLite database in one Cloudflare Container. A Worker routes the public URL to one shared demo instance. It sleeps after five idle minutes and starts again on the next visit.

This is for demonstration: the database returns to the bundled demo state after the container is restarted. Orders already live only in browser memory. No VPS, purchased domain, R2 bucket or D1 migration is required.

## Deploy from Windows

1. In your Cloudflare account, enable the Workers Paid plan. Containers require this plan; its minimum monthly charge is US$5, with additional charges possible beyond included usage. See [pricing](https://developers.cloudflare.com/containers/platform/pricing/).
2. Install Node.js 24 LTS or newer supported LTS, and start Docker Desktop using Linux containers. Docker is required to build the image during deployment.
3. Open PowerShell in the project root and run:

   ```powershell
   cd cloudflare
   npm.cmd install
   npm.cmd run login
   ```

   Complete the Cloudflare login in your browser. Select the account where you enabled the paid plan.
4. Deploy:

   ```powershell
   npm.cmd run deploy
   ```

   This builds the frontend and Python container and uploads them to Cloudflare. The existing local Compose services and database are separate.
5. Open the `workers.dev` URL printed by deployment. Its format is:

   ```text
   https://pike-textiles-demo.YOUR_WORKERS_SUBDOMAIN.workers.dev
   ```

   Initial container provisioning can take several minutes. On later cold starts, allow a few seconds for Python to start. If a starting message appears, refresh after a short wait.
6. Load the 20-swatch example and continue to costing. Test the public URL from your phone, then switch your computer off: the application runs on Cloudflare.

See Cloudflare's [container deployment guide](https://developers.cloudflare.com/containers/get-started/).

## Optional custom domain

The provided URL is sufficient for an interview. If you want a domain you own, open Workers & Pages, select `pike-textiles-demo`, then Settings, Domains & Routes, Add, Custom Domain. Enter a hostname on a domain active in that Cloudflare account and follow the dashboard instructions. A custom domain is not required for initial deployment.

## Update and remove

From this directory, run `npm.cmd run deploy` again after source changes. Every image build includes fresh demonstration data.

After the interview, remove the Worker and its associated Container application in the Cloudflare dashboard if you no longer need them. Review billing separately: deleting the application does not cancel the Workers Paid plan.

## Local checks

`npm.cmd run check` bundles and checks the Worker without publishing it. It requires the deployment dependencies to be installed.

To test the complete image locally, run these commands from the project root:

```powershell
docker build --platform linux/amd64 -f cloudflare/Dockerfile -t pike-textiles-interview .
docker run --rm -p 127.0.0.1:8081:8000 pike-textiles-interview
```

Open http://localhost:8081/. Stop the local preview with Ctrl+C. The Cloudflare deployment does not depend on this local preview remaining open.

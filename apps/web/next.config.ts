import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  // Cache Components: static shell by default, "use cache" is opt-in per function,
  // anything uncached must sit behind <Suspense> and streams in at request time.
  cacheComponents: true,
  partialPrefetching: true,
};

// withWorkflow compiles "use workflow" / "use step" functions into durable
// handlers (served under /.well-known/workflow/*).
export default withWorkflow(nextConfig);
